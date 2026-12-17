import * as mock from "@/lib/mock-api";
import { ApiError, apiDownload, apiRequest } from "@/lib/api-client";
import { copyOfForm } from "@/lib/form-defaults";
import {
  completedFormFromApi,
  formFromApi,
  formStatusToApi,
  formToApi,
  questionToApi,
  ownResponsesFromApi,
  respondentResultsFromApi,
  respondentStatusFromApi,
  responseFromApi,
  type ApiCompletedForm,
  type ApiForm,
  type ApiPage,
  type ApiQuestion,
  type ApiOwnResponses,
  type ApiRespondentResults,
  type ApiRespondentStatus,
  type ApiResponse,
} from "@/lib/api-mappers";
import type {
  CompletedForm,
  FileAnswer,
  Form,
  FormResponse,
  OwnResponse,
  RespondentResults,
  RespondentStatus,
  SubmitAnswer,
} from "@/types/form";

/*
 * The single place components get form data from.
 * NEXT_PUBLIC_USE_MOCK_API=true  → fake backend in localStorage (offline dev)
 * NEXT_PUBLIC_USE_MOCK_API=false → the real API (Swagger: /api)
 * Shapes are translated in api-mappers.ts, so components never see API names.
 */
const USE_MOCK_API = process.env.NEXT_PUBLIC_USE_MOCK_API === "true";

/* ---------- Reading forms ---------- */

/**
 * GET /forms. The list endpoint does not include questions, so
 * `questions` is empty here — load a single form to get them.
 */
export async function getForms(): Promise<Form[]> {
  if (USE_MOCK_API) return mock.getForms();
  const forms = await apiRequest<ApiForm[]>("/forms");
  return forms.map((f) => formFromApi(f));
}

/**
 * GET /forms/available returns published, non-expired forms and a
 * respondent-specific hasResponded flag for each one.
 */
export async function getAvailableForms(): Promise<Form[]> {
  if (USE_MOCK_API) {
    throw new Error("Available respondent forms require the live API.");
  }
  const forms = await apiRequest<ApiForm[]>("/forms/available");
  if (forms.some((form) => typeof form.hasResponded !== "boolean" || !form.slug)) {
    throw new Error("The available forms response must include completion status and a share slug.");
  }
  return forms.map((form) => formFromApi(form));
}

/**
 * GET /forms/completed: forms the signed-in respondent has submitted,
 * including ones that have since closed, newest submission first.
 * Anonymous forms never appear (they do not record who responded).
 */
export async function getCompletedForms(): Promise<CompletedForm[]> {
  if (USE_MOCK_API) {
    throw new Error("Completed respondent forms require the live API.");
  }
  const forms = await apiRequest<ApiCompletedForm[]>("/forms/completed");
  return forms.map(completedFormFromApi);
}

/** GET /forms/{id} + GET /forms/{id}/questions, in parallel. */
export async function getFormById(id: string): Promise<Form | undefined> {
  if (USE_MOCK_API) return mock.getFormById(id);
  try {
    const [form, questions] = await Promise.all([
      apiRequest<ApiForm>(`/forms/${id}`),
      apiRequest<ApiQuestion[]>(`/forms/${id}/questions`),
    ]);
    return formFromApi(form, questions);
  } catch (err) {
    // 404 = no such form; 400 = id is not a valid UUID
    if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
      return undefined;
    }
    throw err;
  }
}

/* ---------- Saving forms (builder) ---------- */

/**
 * Makes the server's questions match the builder's, in order:
 * edit the ones that exist, add the new ones, delete the removed ones,
 * then send the final order.
 */
async function syncQuestions(formId: string, form: Form): Promise<void> {
  const serverQuestions = await apiRequest<ApiQuestion[]>(`/forms/${formId}/questions`);
  const serverIds = new Set(serverQuestions.map((q) => q.id));
  const keptIds = new Set(form.questions.map((q) => q.id));

  // One at a time, in order, so new questions are appended in the right order
  const finalIds: string[] = [];
  for (const question of form.questions) {
    const body = JSON.stringify(questionToApi(question));
    if (serverIds.has(question.id)) {
      await apiRequest(`/forms/${formId}/questions/${question.id}`, { method: "PATCH", body });
      finalIds.push(question.id);
    } else {
      // New in the builder: the server assigns the real id
      const created = await apiRequest<ApiQuestion>(`/forms/${formId}/questions`, {
        method: "POST",
        body,
      });
      finalIds.push(created.id);
    }
  }

  for (const q of serverQuestions) {
    if (!keptIds.has(q.id)) {
      await apiRequest(`/forms/${formId}/questions/${q.id}`, { method: "DELETE" });
    }
  }

  if (finalIds.length > 1) {
    await apiRequest(`/forms/${formId}/questions/order`, {
      method: "PATCH",
      body: JSON.stringify({ questionIds: finalIds }),
    });
  }
}

/**
 * Thrown when POST /forms worked but a later step (adding questions,
 * reloading) failed. The form now exists on the server, so the caller
 * must switch to updating `formId` — creating again would duplicate it.
 */
export class PartialSaveError extends Error {
  constructor(public readonly formId: string) {
    super("The form was created, but not all of it was saved.");
    this.name = "PartialSaveError";
  }
}

/** POST /forms, then add each question. Returns the saved form with server ids. */
export async function createForm(form: Form): Promise<Form> {
  if (USE_MOCK_API) return mock.createForm(form);

  const created = await apiRequest<ApiForm>("/forms", {
    method: "POST",
    body: JSON.stringify(formToApi(form)),
  });
  try {
    await syncQuestions(created.id, form);
    const saved = await getFormById(created.id);
    if (!saved) throw new Error("Created form could not be reloaded");
    return saved;
  } catch {
    // Safe to retry with updateForm: syncQuestions re-adds the builder's
    // questions and deletes any half-saved leftovers on the server.
    throw new PartialSaveError(created.id);
  }
}

/** PATCH /forms/{id}, then sync questions if they were part of the update. */
export async function updateForm(id: string, updates: Partial<Form>): Promise<Form | undefined> {
  if (USE_MOCK_API) return mock.updateForm(id, updates);

  const current = await getFormById(id);
  if (!current) return undefined;
  const next: Form = { ...current, ...updates };

  await apiRequest(`/forms/${id}`, {
    method: "PATCH",
    body: JSON.stringify(formToApi(next)),
  });
  if (updates.questions) await syncQuestions(id, next);
  return getFormById(id);
}

/**
 * Makes an editable draft copy of a form and returns it.
 * GET /forms has no questions, so the full form is loaded first; then
 * createForm does POST /forms and adds each question. Like createForm,
 * this throws PartialSaveError if the copy exists but not every question
 * made it across.
 */
export async function duplicateForm(id: string): Promise<Form> {
  const original = await getFormById(id);
  if (!original) throw new ApiError("Form not found", 404);
  return createForm(copyOfForm(original));
}

/** DELETE /forms/{id} (soft delete: the form can be restored) */
export async function deleteForm(id: string): Promise<boolean> {
  if (USE_MOCK_API) return mock.deleteForm(id);
  await apiRequest(`/forms/${id}`, { method: "DELETE" });
  return true;
}

/**
 * GET /forms/deleted: soft-deleted forms, most recently deleted first.
 * Creators get their own; admins get everyone's. Same fields as GET /forms
 * plus deleted_at.
 */
export async function getDeletedForms(): Promise<Form[]> {
  if (USE_MOCK_API) return mock.getDeletedForms();
  const forms = await apiRequest<ApiForm[]>("/forms/deleted");
  return forms.map((f) => formFromApi(f));
}

/**
 * POST /forms/{id}/restore: undoes a delete and returns the form, with
 * its counts, ready to go back into the forms list. Questions, responses
 * and status are unchanged, so a published form is live again at once.
 * 404 = nothing to restore (already restored, or not this user's).
 */
export async function restoreForm(id: string): Promise<Form> {
  if (USE_MOCK_API) return mock.restoreForm(id);
  const form = await apiRequest<ApiForm>(`/forms/${id}/restore`, { method: "POST" });
  return formFromApi(form);
}

/**
 * POST /forms/{id}/publish → { id, status, slug }.
 * Repeated calls keep the same slug, so this is also how we get the
 * share link for a published form whose slug we don't have yet.
 */
export async function publishForm(id: string): Promise<Form> {
  if (USE_MOCK_API) return mock.publishForm(id);
  await apiRequest(`/forms/${id}/publish`, { method: "POST" });
  return (await getFormById(id))!;
}

/**
 * PATCH /forms/{id}/status — closes or reopens a form.
 * The API only allows PUBLISHED → CLOSED and CLOSED → PUBLISHED
 * (anything else is a 400). Drafts go live through publishForm instead.
 */
export async function setFormStatus(id: string, status: "published" | "closed"): Promise<Form> {
  if (USE_MOCK_API) return mock.setFormStatus(id, status);
  await apiRequest(`/forms/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status: formStatusToApi(status) }),
  });
  const updated = await getFormById(id);
  if (!updated) throw new ApiError("Form not found", 404);
  return updated;
}

/**
 * Changes only a form's deadline ("YYYY-MM-DD", or null for none).
 * Admins and the form's owner may do this at any time, even after
 * responses have come in.
 *
 * PATCH /forms/{id} with only `settings`: formToApi's full body (with
 * `description` and `type`) is rejected once a form has responses.
 * The API treats `settings` differently depending on that, too:
 * - with responses, it MERGES what we send into the stored settings, and
 *   refuses changes to anything but the deadline and visibility, so we
 *   send the deadline alone;
 * - without responses, it REPLACES the stored settings, so we send them
 *   all, or the others would be wiped.
 * An unknown count is treated as "no responses": the worst case is a
 * refused request, never lost settings.
 */
export async function setFormDeadline(form: Form, deadline: string | null): Promise<Form> {
  const updated: Form = { ...form, settings: { ...form.settings, deadline } };
  if (USE_MOCK_API) {
    await mock.updateForm(form.form_id, { settings: updated.settings });
    return updated;
  }
  const all = formToApi(updated).settings;
  const settings = (form.response_count ?? 0) > 0 ? { deadline: all.deadline } : all;
  await apiRequest(`/forms/${form.form_id}`, {
    method: "PATCH",
    body: JSON.stringify({ settings }),
  });
  return updated;
}

/** Removes the deadline (used when reopening a form whose deadline passed). */
export async function clearFormDeadline(form: Form): Promise<void> {
  await setFormDeadline(form, null);
}

/* ---------- Public form + responses ---------- */

/** GET /forms/share/{slug} — public; includes the ordered questions. */
export async function getFormBySlug(slug: string): Promise<Form> {
  if (USE_MOCK_API) return mock.getFormBySlug(slug);
  const form = await apiRequest<ApiForm>(`/forms/share/${encodeURIComponent(slug)}`, {
    auth: false,
  });
  return formFromApi(form, form.questions ?? []);
}

/**
 * Does this form need to know who is answering? True unless it is
 * anonymous — and one-response-per-person always needs an identity to
 * check against. The respondent page uses the same rule to ask people
 * to sign in, and to decide whether to send their token.
 */
export function formIdentifiesRespondent(settings: Form["settings"]): boolean {
  return !settings.anonymous || settings.one_response;
}

/** True once the deadline day has fully passed (local time). */
export function deadlineHasPassed(settings: Form["settings"]): boolean {
  const { deadline } = settings;
  return Boolean(deadline && new Date(`${deadline}T23:59:59`) < new Date());
}
/**
 * GET /forms/{id}/my-status: can the signed-in person answer this form, and
 * what may they see? Works for every role. Asked before the questions are
 * shown, so a second attempt at a one-response form is stopped up front.
 *
 * Returns null when we cannot tell (mock mode, signed out, network error):
 * the form is then shown, and the server's 409 on submit is the final check.
 */
export async function getMyStatus(formId: string): Promise<RespondentStatus | null> {
  if (USE_MOCK_API) return null;
  try {
    return respondentStatusFromApi(
      await apiRequest<ApiRespondentStatus>(`/forms/${formId}/my-status`),
    );
  } catch {
    return null;
  }
}

/** Closed by status, or the deadline day has fully passed. */
export function isFormClosed(form: Form): boolean {
  return form.status === "closed" || deadlineHasPassed(form.settings);
}

/*
 * Embedded widget (FE-21): requests from /embed carry the site's project
 * key in this header so the server can tell which project a response came
 * through. ⚠️ PROPOSED (BE2-16) — today's API ignores it.
 */
const PROJECT_KEY_HEADER = "X-Project-Key";

function projectKeyHeaders(projectKey?: string): Record<string, string> {
  return projectKey ? { [PROJECT_KEY_HEADER]: projectKey } : {};
}

/**
 * POST /forms/{formId}/questions/{questionId}/files (multipart).
 * Returns { name, url, size } to put in the answer when submitting.
 *
 * `identify`: send the signed-in person's token. Pass false for anonymous
 * forms — otherwise a signed-in respondent would be identified to the
 * server even though the form promised anonymity.
 */
export async function uploadFileAnswer(
  formId: string,
  questionId: string,
  file: File,
  identify: boolean,
  projectKey?: string,
): Promise<FileAnswer> {
  if (USE_MOCK_API) return mock.uploadFileAnswer(file);
  const body = new FormData();
  body.append("file", file);
  const uploaded = await apiRequest<{ name: string; url: string; size: number }>(
    `/forms/${formId}/questions/${questionId}/files`,
    { method: "POST", body, auth: identify, headers: projectKeyHeaders(projectKey) },
  );
  return { ...uploaded, type: file.type };
}

/**
 * POST /forms/{formId}/responses — body = SubmitResponseDto.
 *
 * `identify`: send the signed-in person's token. The API requires it for
 * non-anonymous or one-response-per-person forms; for anonymous forms we
 * deliberately leave it off so the response cannot be tied to anyone.
 */
export async function submitResponse(
  formId: string,
  answers: SubmitAnswer[],
  identify: boolean,
  projectKey?: string,
): Promise<FormResponse> {
  if (USE_MOCK_API) return mock.submitResponse(formId, answers);

  // File answers: send only what the API asked for ({ name, url, size })
  const cleaned = answers.map((a) =>
    Array.isArray(a.value) && typeof a.value[0] === "object"
      ? { ...a, value: (a.value as FileAnswer[]).map(({ name, url, size }) => ({ name, url, size })) }
      : a,
  );

  const saved = await apiRequest<ApiResponse>(`/forms/${formId}/responses`, {
    method: "POST",
    body: JSON.stringify({ answers: cleaned }),
    auth: identify,
    headers: projectKeyHeaders(projectKey),
  });
  return responseFromApi(saved);
}

/** GET /forms/{formId}/responses, every page (100 per request), newest first. */
export async function getFormResponses(formId: string): Promise<FormResponse[]> {
  if (USE_MOCK_API) return mock.getFormResponses(formId);

  const all: ApiResponse[] = [];
  for (let page = 1; page <= 50; page++) {
    const result = await apiRequest<ApiPage<ApiResponse>>(
      `/forms/${formId}/responses?page=${page}&limit=100`,
    );
    all.push(...result.items);
    if (page >= result.pagination.totalPages) break;
  }
  return all
    .map(responseFromApi)
    .sort((a, b) => b.submitted_at.localeCompare(a.submitted_at));
}

export type ExportFormat = "csv" | "xlsx";

/**
 * GET /forms/{formId}/responses/export.csv  (CSV)
 * GET /forms/{formId}/responses/export.xlsx (Excel workbook)
 * Saves the file as "<form-title>.<format>".
 */
export async function exportResponses(
  formId: string,
  title: string,
  format: ExportFormat,
): Promise<void> {
  if (USE_MOCK_API) throw new Error("Export needs the real API.");
  const safeName = title.replace(/[^\w-]+/g, "-").toLowerCase() || "responses";
  await apiDownload(`/forms/${formId}/responses/export.${format}`, `${safeName}.${format}`);
}

/* ---------- What respondents may see ---------- */

/**
 * GET /forms/{id}/responses/mine: your own responses, newest first.
 * 403 when the owner has not allowed it or the form is anonymous.
 */
export async function getMyResponses(formId: string): Promise<OwnResponse[]> {
  if (USE_MOCK_API) throw new ApiError("Viewing your answers needs the real API.", 404);
  return ownResponsesFromApi(
    await apiRequest<ApiOwnResponses>(`/forms/${formId}/responses/mine`),
  );
}

/**
 * GET /forms/{id}/responses/results: totals only. 403 when results are not
 * shared or (signed-in forms) you have not responded; 401 when you must
 * sign in. `identify`: send our token (not on anonymous forms).
 */
export async function getRespondentResults(
  formId: string,
  identify: boolean,
): Promise<RespondentResults> {
  if (USE_MOCK_API) throw new ApiError("Viewing results needs the real API.", 404);
  return respondentResultsFromApi(
    await apiRequest<ApiRespondentResults>(`/forms/${formId}/responses/results`, {
      auth: identify,
    }),
  );
}
