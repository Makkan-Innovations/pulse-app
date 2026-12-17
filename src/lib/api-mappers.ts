import type {
  CompletedForm,
  Form,
  FormQuestion,
  FormResponse,
  FormStatus,
  FormType,
  OwnResponse,
  QuestionType,
  RespondentBlockReason,
  RespondentResults,
  RespondentStatus,
  SubmitAnswer,
} from "@/types/form";

/*
 * Translators between the backend's shapes (Swagger + what the live API
 * actually returns) and the shapes our components use.
 *
 * This is the ONLY file that knows both. If the backend renames a field,
 * fix it here and nothing else changes.
 */

/* ---------- API shapes (what the server sends/receives) ---------- */

type ApiFormType = "FEEDBACK" | "APPLICATION" | "POLL" | "SURVEY";
type ApiFormStatus = "DRAFT" | "PUBLISHED" | "CLOSED";
type ApiQuestionType =
  | "SHORT_TEXT"
  | "LONG_TEXT"
  | "MULTIPLE_CHOICE"
  | "RATING"
  | "FILE_UPLOAD";

export interface ApiFormSettings {
  allowAnonymous?: boolean;
  one_response?: boolean;
  deadline?: string | null; // ISO date-time
  thankYouMessage?: string;
  /** What respondents may see after submitting (both default off). */
  showOwnAnswers?: boolean;
  showResultsToRespondents?: boolean;
  [key: string]: unknown; // keep anything else the backend stores
}

export interface ApiForm {
  id: string;
  title: string;
  description: string | null;
  type: ApiFormType;
  status: ApiFormStatus;
  slug?: string | null;
  settings: ApiFormSettings | null;
  version: number;
  /** ID of the user who created the form. */
  ownerId?: string | null;
  createdAt?: string;
  /** Set on soft-deleted forms (GET /forms/deleted). */
  deletedAt?: string | null;
  /** Total submitted responses, supplied by the forms list endpoint. */
  responseCount?: number;
  /** Number of questions, supplied by the forms list endpoint. */
  questionCount?: number;
  /** Returned by GET /forms/available for the signed-in respondent. */
  hasResponded?: boolean;
  questions?: ApiQuestion[]; // only on GET /forms/share/{slug}
}

export interface ApiQuestionConfig {
  maxLength?: number;
  /** Short text only; the API validates the email format too. */
  format?: "email";
  placeholder?: string;
  options?: string[];
  allowMultiple?: boolean;
  min?: number;
  max?: number;
  maxSizeMb?: number;
  allowedTypes?: string[];
}

export interface ApiQuestion {
  id: string;
  formId?: string;
  type: ApiQuestionType;
  label: string;
  helpText: string | null;
  required: boolean;
  config: ApiQuestionConfig | null;
  position?: number;
}

export interface ApiResponse {
  id: string;
  formId: string;
  submittedAt: string;
  answers: { questionId: string; value: unknown }[];
  /** Who sent it; always null on anonymous forms. */
  respondent?: { id?: string; name?: string | null; email?: string | null } | null;
  respondentId?: string | null;
}

export interface ApiPage<T> {
  items: T[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

/* ---------- Enum maps ---------- */

const formTypeFromApi: Record<ApiFormType, FormType> = {
  FEEDBACK: "feedback",
  APPLICATION: "job_application",
  POLL: "poll",
  SURVEY: "survey",
};
const formTypeToApi: Record<FormType, ApiFormType> = {
  feedback: "FEEDBACK",
  job_application: "APPLICATION",
  poll: "POLL",
  survey: "SURVEY",
};

// SHORT_TEXT <-> short_text: same words, different case
const questionTypeFromApi = (t: ApiQuestionType) => t.toLowerCase() as QuestionType;
const questionTypeToApi = (t: QuestionType) => t.toUpperCase() as ApiQuestionType;

export const formStatusToApi = (s: FormStatus) => s.toUpperCase() as ApiFormStatus;
const formStatusFromApi = (s: ApiFormStatus) => s.toLowerCase() as FormStatus;

/* ---------- Dates ---------- */

// "2026-12-31T22:59:59.000Z" -> "2026-12-31" (in the user's own timezone)
function isoToLocalDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// "2026-12-31" -> end of that day in the user's timezone, as ISO
function localDateToIso(date: string): string {
  return new Date(`${date}T23:59:59`).toISOString();
}

/* ---------- Questions ---------- */

export function questionFromApi(q: ApiQuestion): FormQuestion {
  const c = q.config ?? {};
  const config: FormQuestion["config"] = {};
  if (c.maxLength !== undefined) config.max_length = c.maxLength;
  if (c.format === "email") config.input_format = "email";
  if (c.options) config.options = c.options;
  if (c.allowMultiple !== undefined) config.allow_multiple_answers = c.allowMultiple;
  if (c.min !== undefined) config.min = c.min;
  if (c.max !== undefined) config.max = c.max;
  if (c.maxSizeMb !== undefined) config.max_file_size_mb = c.maxSizeMb;
  if (c.allowedTypes) config.allowed_file_types = c.allowedTypes;

  return {
    id: q.id,
    type: questionTypeFromApi(q.type),
    label: q.label,
    required: q.required,
    help_text: q.helpText ?? undefined,
    config,
  };
}

/** Body for POST /forms/{id}/questions and PATCH .../questions/{id} */
export function questionToApi(q: FormQuestion) {
  const c = q.config ?? {};
  const config: ApiQuestionConfig = {};

  switch (q.type) {
    case "short_text":
      if (c.max_length) config.maxLength = c.max_length;
      if (c.input_format === "email") config.format = "email";
      break;
    case "long_text":
      if (c.max_length) config.maxLength = c.max_length;
      break;
    case "multiple_choice":
      config.options = c.options ?? [];
      config.allowMultiple = c.allow_multiple_answers ?? false;
      break;
    case "rating":
      config.min = c.min ?? 1;
      config.max = c.max ?? 5;
      break;
    case "file_upload":
      config.maxSizeMb = c.max_file_size_mb ?? 5;
      config.allowedTypes = (c.allowed_file_types ?? []).map((t) =>
        t.replace(/^\./, "").toLowerCase(),
      );
      break;
  }

  return {
    type: questionTypeToApi(q.type),
    label: q.label,
    helpText: q.help_text || undefined,
    required: q.required,
    config,
  };
}

/* ---------- Forms ---------- */

const readBool = (value: unknown): boolean | undefined =>
  typeof value === "boolean" ? value : undefined;

export function formFromApi(api: ApiForm, questions: ApiQuestion[] = []): Form {
  const s = api.settings ?? {};
  const ordered = [...questions].sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0),
  );

  return {
    form_id: api.id,
    version: api.version,
    title: api.title,
    description: api.description ?? undefined,
    type: formTypeFromApi[api.type] ?? "survey",
    status: formStatusFromApi(api.status),
    settings: {
      // The API reads both spellings, so we do too
      anonymous: readBool(s.allowAnonymous) ?? readBool(s.anonymous) ?? false,
      one_response: readBool(s.one_response) ?? readBool(s.oneResponse) ?? false,
      deadline: s.deadline ? isoToLocalDate(s.deadline) : null,
      thank_you_message: s.thankYouMessage,
      show_own_answers:
        s.showOwnAnswers === true && !(readBool(s.allowAnonymous) ?? readBool(s.anonymous) ?? false),
      show_results_to_respondents: s.showResultsToRespondents === true,
      invitation_send_mode: s.invitation_send_mode === "on_publish" ? "on_publish" : "manual",
      invitation_recipient_mode: s.invitation_recipient_mode === "selected" ? "selected" : "all_active",
      invitation_recipient_ids: Array.isArray(s.invitation_recipient_ids)
        ? s.invitation_recipient_ids.filter((id): id is string => typeof id === "string")
        : [],
    },
    questions: ordered.map(questionFromApi),
    share_slug: api.slug ?? undefined,
    owner_id: api.ownerId ?? undefined,
    created_at: api.createdAt,
    deleted_at: api.deletedAt ?? undefined,
    response_count: api.responseCount,
    question_count: api.questionCount,
    has_responded: api.hasResponded,
  };
}

/** Body for POST /forms and PATCH /forms/{id} (questions are sent separately) */
export function formToApi(form: Form) {
  const settings: ApiFormSettings = {
    allowAnonymous: form.settings.anonymous,
    one_response: form.settings.one_response,
    deadline: form.settings.deadline ? localDateToIso(form.settings.deadline) : null,
  };
  settings.showOwnAnswers = !form.settings.anonymous && (form.settings.show_own_answers ?? false);
  settings.showResultsToRespondents = form.settings.show_results_to_respondents ?? false;
  if (form.settings.thank_you_message) {
    settings.thankYouMessage = form.settings.thank_you_message;
  }
  settings.invitation_send_mode = form.settings.invitation_send_mode ?? "manual";
  settings.invitation_recipient_mode = form.settings.invitation_recipient_mode ?? "all_active";
  settings.invitation_recipient_ids = form.settings.invitation_recipient_ids ?? [];

  return {
    title: form.title,
    description: form.description || undefined,
    type: formTypeToApi[form.type],
    settings,
  };
}

/* ---------- Responses ---------- */

export function responseFromApi(r: ApiResponse): FormResponse {
  const who = r.respondent;
  const respondent =
    who || r.respondentId
      ? {
          id: who?.id ?? r.respondentId ?? undefined,
          name: who?.name ?? undefined,
          email: who?.email ?? undefined,
        }
      : undefined;
  return {
    respondent,
    id: r.id,
    form_id: r.formId,
    submitted_at: r.submittedAt,
    answers: r.answers.map((a) => ({
      questionId: a.questionId,
      value: a.value as SubmitAnswer["value"],
    })),
  };
}

/* ---------- Respondent status ---------- */

export interface ApiRespondentStatus {
  formId: string;
  hasResponded: boolean;
  canRespond: boolean;
  reason: "FORM_CLOSED" | "DEADLINE_PASSED" | "SIGN_IN_REQUIRED" | "ALREADY_RESPONDED" | null;
  canViewOwnAnswers: boolean;
  canViewResults: boolean;
}

export function respondentStatusFromApi(api: ApiRespondentStatus): RespondentStatus {
  return {
    has_responded: api.hasResponded,
    can_respond: api.canRespond,
    reason: api.reason ? (api.reason.toLowerCase() as RespondentBlockReason) : null,
    can_view_own_answers: api.canViewOwnAnswers,
    can_view_results: api.canViewResults,
  };
}

/* ---------- What respondents may see ---------- */

export interface ApiOwnResponses {
  formId: string;
  items: {
    id: string;
    submittedAt: string;
    answers: { questionId: string; label: string; type: ApiQuestionType; value: unknown }[];
  }[];
}

export function ownResponsesFromApi(api: ApiOwnResponses): OwnResponse[] {
  return api.items.map((item) => ({
    id: item.id,
    submitted_at: item.submittedAt,
    answers: item.answers.map((a) => ({
      questionId: a.questionId,
      label: a.label,
      type: questionTypeFromApi(a.type),
      value: a.value as SubmitAnswer["value"],
    })),
  }));
}

export interface ApiRespondentResults {
  formId: string;
  responseCount: number;
  questions: {
    questionId: string;
    label: string;
    type: ApiQuestionType;
    answerCount: number;
    stats: {
      optionCounts?: { option: string; count: number }[];
      average?: number | null;
      min?: number | null;
      max?: number | null;
    };
  }[];
}

export function respondentResultsFromApi(api: ApiRespondentResults): RespondentResults {
  return {
    response_count: api.responseCount,
    questions: api.questions.map((q) => ({
      question_id: q.questionId,
      label: q.label,
      type: questionTypeFromApi(q.type),
      answer_count: q.answerCount,
      option_counts: q.stats?.optionCounts,
      average: q.stats?.average,
      min: q.stats?.min,
      max: q.stats?.max,
    })),
  };
}

/* ---------- Completed forms ---------- */

export interface ApiCompletedForm extends ApiForm {
  lastSubmittedAt: string;
  submissionCount: number;
  acceptingResponses: boolean;
  canRespondAgain: boolean;
}

export function completedFormFromApi(api: ApiCompletedForm): CompletedForm {
  return {
    ...formFromApi(api),
    last_submitted_at: api.lastSubmittedAt,
    submission_count: api.submissionCount,
    accepting_responses: api.acceptingResponses,
    can_respond_again: api.canRespondAgain,
  };
}
