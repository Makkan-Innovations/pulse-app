"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleCheck, History, LoaderCircle } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { AlreadyRespondedState } from "@/components/respondent/already-responded-state";
import { QuestionRenderer } from "@/components/questions/question-renderer";
import { SignInRequiredDialog } from "@/components/respondent/sign-in-required-dialog";
import { SubmissionError } from "@/components/respondent/submission-error";
import { useSavedAnswers } from "@/hooks/use-saved-answers";
import { ApiError } from "@/lib/api-client";
import {
  formIdentifiesRespondent,
  submitResponse,
  uploadFileAnswer,
} from "@/lib/forms-api";
import { formatDateTime } from "@/lib/answer-format";
import {
  asksForEmail,
  isEmptyAnswer,
  mapApiAnswerErrors,
  toSubmitAnswers,
  validateAllAnswers,
  validateAnswer,
} from "@/lib/response-validation";
import type { AnswerValue, Form, FormResponse } from "@/types/form";

interface RespondentFormProps {
  form: Form;
  /**
   * "live": the public page — submits to the API.
   * "preview": the builder — same UI and validation, but nothing is sent.
   */
  mode: "live" | "preview";
  onSubmitted?: (response: FormResponse) => void;
  /** Inside the /embed widget: smaller title, and the site's project key is sent. */
  embed?: { projectKey: string };
}

type Banner = { title: string; messages: string[]; needsSignIn?: boolean } | null;

export function RespondentForm({ form, mode, onSubmitted, embed }: RespondentFormProps) {
  const idPrefix = useId();
  const pathname = usePathname();
  const isPreview = mode === "preview";

  // Forms that record who responds reject anonymous submissions (401), so
  // tell signed-out visitors up front instead of after they've answered.
  // Wait for isLoading: until the session is read from storage we don't know.
  const { user, isLoading: authLoading } = useAuth();

  // Answers are saved in this browser as people type (live form only),
  // so a refresh or closed tab doesn't lose them
  const { answers, setAnswers, restored, discard } = useSavedAnswers({
    form,
    owner: user?.id ?? "guest",
    enabled: !isPreview,
  });
  // The "we restored your answers" notice, and its "Start over" confirm step
  const [showRestored, setShowRestored] = useState(restored !== null);
  const [confirmingStartOver, setConfirmingStartOver] = useState(false);
  const hasFileQuestions = form.questions.some((q) => q.type === "file_upload");

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<Banner>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasFailedOnce, setHasFailedOnce] = useState(false);
  const [alreadyResponded, setAlreadyResponded] = useState(false);
  const [previewPassed, setPreviewPassed] = useState(false);
  const [signInDismissed, setSignInDismissed] = useState(false);

  // Same rule decides whether our token is sent with the answers
  const formNeedsSignIn = formIdentifiesRespondent(form.settings);
  const showSignInDialog =
    !isPreview && formNeedsSignIn && !authLoading && !user && !signInDismissed;
  const showRespondentIdentity =
    !isPreview &&
    !embed &&
    !form.settings.anonymous &&
    user?.role?.toLowerCase() === "respondent";

  // An anonymous form that asks for an email can still identify people:
  // say so rather than promise anonymity the answers themselves undo.
  const anonymousButAsksEmail =
    form.settings.anonymous && form.questions.some(asksForEmail);

  const hasRequired = form.questions.some((q) => q.required);

  const answeredCount = form.questions.filter(
    (q) => !isEmptyAnswer(answers[q.id] ?? null),
  ).length;
  const progress = form.questions.length
    ? Math.round((answeredCount / form.questions.length) * 100)
    : 0;

  function handleChange(questionId: string, value: AnswerValue) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    setPreviewPassed(false);

    // Inline validation: once a question has an error, re-check it on every
    // change so the message disappears the moment it is fixed. We do NOT
    // validate untouched questions while typing — that would nag.
    if (errors[questionId]) {
      const question = form.questions.find((q) => q.id === questionId)!;
      const problem = validateAnswer(question, value);
      setErrors((prev) => {
        const next = { ...prev };
        if (problem) next[questionId] = problem;
        else delete next[questionId];
        return next;
      });
    }
  }

  function startOver() {
    // Clearing the answers also clears the saved copy (saving nothing
    // removes it) — see useSavedAnswers
    setAnswers({});
    setErrors({});
    setBanner(null);
    setShowRestored(false);
    setConfirmingStartOver(false);
  }

  /** Scroll to and focus the first question with an error. */
  function focusFirstError(errorMap: Record<string, string>) {
    const first = form.questions.find((q) => errorMap[q.id]);
    if (!first) return;
    // Wait one frame so the error message has rendered
    requestAnimationFrame(() => {
      const card = document.getElementById(`${idPrefix}-${first.id}-card`);
      // Some people turn animations off (motion sickness): jump instead
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      card?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
      card?.focus({ preventScroll: true });
    });
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBanner(null);

    // 1. Check everything locally first — instant feedback, no request
    const localErrors = validateAllAnswers(form.questions, answers);
    setErrors(localErrors);
    if (Object.keys(localErrors).length > 0) {
      focusFirstError(localErrors);
      return;
    }

    if (isPreview) {
      setPreviewPassed(true);
      return;
    }

    // 2. Send to the API, which validates again (never trust the client)
    setIsSubmitting(true);
    try {
      const response = await submitResponse(
        form.form_id,
        toSubmitAnswers(form.questions, answers),
        formNeedsSignIn,
        embed?.projectKey,
      );
      // Sent: the saved copy has done its job, don't leave it on the device
      discard();
      onSubmitted?.(response);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400 && err.details.length) {
        // The API rejected specific answers: put each under its question
        const { byQuestion, general } = mapApiAnswerErrors(err.details);
        setErrors(byQuestion);
        focusFirstError(byQuestion);
        if (general.length) {
          setBanner({ title: "Some answers need attention.", messages: general });
        }
      } else if (err instanceof ApiError && err.status === 401) {
        // Non-anonymous forms need to know who is answering
        setBanner({
          title: "Sign in to answer this form.",
          messages: ["This form records who responds, so you need to be signed in. Sign in, then answer it again."],
          needsSignIn: true,
        });
      } else if (err instanceof ApiError && err.status === 409) {
        // Server confirms this user has already responded
        discard();
        setAlreadyResponded(true);
        window.scrollTo({ top: 0 });
      }
      } else if (err instanceof ApiError && (err.status === 400 || err.status === 404)) {
        // Closed, past its deadline, or removed while they were answering
        setBanner({
          title: "This form is no longer accepting responses.",
          messages: [err.message],
        });
      } else {
        // Network/server failure: same answers can simply be re-sent
        setHasFailedOnce(true);
        setBanner({
          title: "Your answers were not sent.",
          messages: [
            "The connection dropped on the way. Nothing has been lost — everything you typed is still on this page. Press Try again.",
          ],
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  const errorCount = Object.keys(errors).length;

  // On the public page the form title is the page's main heading (h1).
  // In the builder preview it sits under the builder's own h1, so h2.
  const TitleHeading = isPreview ? "h2" : "h1";

  if (alreadyResponded && !isPreview) {
    return (
      <AlreadyRespondedState
        formTitle={form.title}
        settings={form.settings}
        viewHref={!embed && form.share_slug ? `/f/${encodeURIComponent(form.share_slug)}/view` : undefined}
        showBackLink={!embed && user?.role?.toLowerCase() === "respondent"}
      />
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <SignInRequiredDialog
        open={showSignInDialog}
        onOpenChange={(open) => setSignInDismissed(!open)}
        returnPath={pathname}
      />

      {showRespondentIdentity && user && (
        <div className="flex items-start gap-3 rounded-xl border border-[#dce2fa] bg-[#f5f7ff] px-4 py-3 text-sm">
          <div className="min-w-0">
            <p className="font-medium text-slate-800">You are responding to this form as</p>
            <p className="mt-0.5 break-words text-slate-600">
              <span className="font-semibold text-slate-900">{user.name}</span>
              <span> · {user.email}</span>
            </p>
          </div>
        </div>
      )}

      <div>
        {/* React 19 moves this <title> into <head>: the browser tab and
            screen readers' "page title" show the form's name */}
        {!isPreview && <title>{`${form.title || "Form"} | Pulse`}</title>}
        <TitleHeading
          className={
            isPreview || embed
              ? "break-words text-lg font-semibold text-slate-900 sm:text-xl"
              : "break-words text-[26px] font-semibold tracking-tight text-slate-900 sm:text-[32px]"
          }
        >
          {form.title || "Untitled form"}
        </TitleHeading>
        {form.description && (
          <p className="mt-1.5 whitespace-pre-line break-words text-slate-500">{form.description}</p>
        )}
        <p className="mt-1.5 text-sm text-slate-500">
          {form.questions.length}{" "}
          {form.questions.length === 1 ? "question" : "questions"}
          {form.settings.anonymous &&
            (anonymousButAsksEmail
              ? " · Your account is not linked to your answers, but this form asks for your email address, which the form owner will see."
              : " · Your answers are not linked to your name.")}
        </p>
        {hasRequired && (
          <p className="mt-1 text-sm text-slate-500">
            <span className="text-red-600" aria-hidden="true">*</span> Required
            <span className="sr-only">: questions marked with an asterisk need an answer.</span>
          </p>
        )}
      </div>

      {/* Progress */}
      <div
        role="progressbar"
        aria-label="Questions answered"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="h-1.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div
          className="h-full rounded-full bg-[#050d63] transition-[width] duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>

      {showRestored && restored && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-[#c9d2fb] bg-[#eef1fd] px-4 py-3 text-sm text-slate-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2">
            <History className="mt-0.5 h-4 w-4 shrink-0 text-[#050d63]" aria-hidden="true" />
            <span>
              {confirmingStartOver ? (
                "Clear all your answers and start again?"
              ) : (
                <>
                  Welcome back — we restored {restored.count}{" "}
                  {restored.count === 1 ? "answer" : "answers"} you saved on{" "}
                  {formatDateTime(restored.savedAt)}.
                  {hasFileQuestions && " Files aren’t saved, so attach them again."}
                </>
              )}
            </span>
          </p>
          <div className="flex shrink-0 gap-2">
            {confirmingStartOver ? (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmingStartOver(false)}
                  className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-900 hover:bg-slate-50"
                >
                  Keep them
                </button>
                <button
                  type="button"
                  onClick={startOver}
                  className="inline-flex h-9 items-center rounded-lg bg-red-600 px-3 font-semibold text-white hover:bg-red-700"
                >
                  Clear answers
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingStartOver(true)}
                className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-900 hover:bg-slate-50"
              >
                Start over
              </button>
            )}
          </div>
        </div>
      )}

      {banner && <SubmissionError title={banner.title} messages={banner.messages} />}
      {banner?.needsSignIn && (
        <Link
          href={`/signin?next=${encodeURIComponent(pathname)}`}
          className="inline-flex h-11 w-fit items-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
        >
          Sign in and come back
        </Link>
      )}

      {errorCount > 0 && !banner && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {errorCount === 1
            ? "1 question needs attention."
            : `${errorCount} questions need attention.`}
        </p>
      )}

      {form.questions.length === 0 && (
        <p className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500">
          {isPreview ? "Add questions to preview your form." : "This form has no questions yet."}
        </p>
      )}

      {form.questions.map((question) => (
        <QuestionRenderer
          key={question.id}
          idPrefix={idPrefix}
          headingLevel={isPreview ? 3 : 2}
          question={question}
          value={answers[question.id] ?? null}
          onChange={(value) => handleChange(question.id, value)}
          error={errors[question.id]}
          uploadFile={
            isPreview
              ? undefined
              : (file) =>
                  uploadFileAnswer(form.form_id, question.id, file, formNeedsSignIn, embed?.projectKey)
          }
        />
      ))}

      {form.questions.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="submit"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#050d63] px-6 text-sm font-semibold text-white transition hover:bg-[#0a1580] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {isSubmitting && (
              <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
            )}
            {isSubmitting
              ? "Submitting…"
              : hasFailedOnce
                ? "Try again"
                : isPreview
                  ? "Check answers"
                  : "Submit answers"}
          </button>
          <small className="text-slate-500">
            {isPreview ? (
              "Preview only — answers are not sent."
            ) : (
              <>
                You cannot change your answers after submitting.
                <br />
                Your answers are saved on this device until you submit
                {hasFileQuestions && " (files aren’t)"}.
              </>
            )}
          </small>
        </div>
      )}

      {previewPassed && (
        <p role="status" className="flex items-center gap-2 text-sm font-medium text-green-700">
          <CircleCheck className="h-4 w-4" aria-hidden="true" />
          Everything is valid. A respondent would see the confirmation screen now.
        </p>
      )}
    </form>
  );
}
