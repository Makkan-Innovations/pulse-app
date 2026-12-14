"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { SearchX } from "lucide-react";

import { AlreadyRespondedState } from "@/components/respondent/already-responded-state";
import { ClosedFormState } from "@/components/respondent/closed-form-state";
import { PublicFormHeader } from "@/components/respondent/public-form-header";
import { RespondentForm } from "@/components/respondent/respondent-form";
import { SubmissionConfirmation } from "@/components/respondent/submission-confirmation";
import { useAuth } from "@/components/auth-provider";
import { PublicFormSkeleton } from "@/components/shared/loading-state";
import { ApiError } from "@/lib/api-client";
import { getFormBySlug, getMyResponseStatus, isFormClosed } from "@/lib/forms-api";
import type { Form, FormResponse } from "@/types/form";

type PageState =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error" }
  | { kind: "closed"; form: Form }
  | { kind: "open"; form: Form }
  | { kind: "already-responded"; form: Form }
  | { kind: "submitted"; form: Form; response: FormResponse };

export default function RespondentFormPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, isLoading: authLoading } = useAuth();
  const [state, setState] = useState<PageState>({ kind: "loading" });
  // One-response forms: has this person already answered? Checked before
  // the questions are shown; the id of the form we have an answer for.
  const [checkedFormId, setCheckedFormId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    getFormBySlug(slug)
      .then((form) => {
        if (cancelled) return;
        setState(isFormClosed(form) ? { kind: "closed", form } : { kind: "open", form });
      })
      .catch((err) => {
        if (cancelled) return;
        setState(
          err instanceof ApiError && err.status === 404
            ? { kind: "not-found" }
            : { kind: "error" },
        );
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const openForm = state.kind === "open" ? state.form : null;
  const needsResponseCheck = Boolean(
    openForm && openForm.settings.one_response && !openForm.settings.anonymous,
  );

  useEffect(() => {
    // Signed out: the sign-in dialog handles them; nothing to check yet
    if (!openForm || !needsResponseCheck || authLoading || !user) return;
    let cancelled = false;
    getMyResponseStatus(openForm.form_id).then((hasResponded) => {
      if (cancelled) return;
      if (hasResponded) setState({ kind: "already-responded", form: openForm });
      setCheckedFormId(openForm.form_id);
    });
    return () => {
      cancelled = true;
    };
  }, [openForm, needsResponseCheck, authLoading, user]);

  const anonymous = "form" in state ? state.form.settings.anonymous : false;
  const isRespondent = user?.role?.toLowerCase() === "respondent";
  const holdQuestions =
    needsResponseCheck &&
    (authLoading || (Boolean(user) && checkedFormId !== openForm?.form_id));

  return (
    <div className="min-h-screen w-full bg-slate-50">
      <PublicFormHeader anonymous={anonymous} />

      <main className="mx-auto w-full max-w-180 px-4 py-6 sm:px-6 sm:py-10">
        {(state.kind === "loading" || (state.kind === "open" && holdQuestions)) && (
          <PublicFormSkeleton />
        )}

        {state.kind === "not-found" && (
          <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
            <span className="flex h-18 w-18 items-center justify-center rounded-3xl bg-slate-100 text-slate-500">
              <SearchX className="h-8 w-8" aria-hidden="true" />
            </span>
            <h1 className="text-2xl font-semibold text-slate-900">
              We could not find this form.
            </h1>
            <p className="text-slate-500">
              Check the link with the person who shared it. It may have been
              mistyped, or the form may have been removed.
            </p>
          </div>
        )}

        {state.kind === "error" && (
          <div className="mx-auto max-w-lg py-16 text-center">
            <h1 className="text-2xl font-semibold text-slate-900">
              This form did not load.
            </h1>
            <p className="mt-3 text-slate-500">Check your connection and reload the page.</p>
          </div>
        )}

        {state.kind === "closed" && (
          <ClosedFormState deadline={state.form.settings.deadline} />
        )}

        {state.kind === "already-responded" && (
          <AlreadyRespondedState
            formTitle={state.form.title}
            settings={state.form.settings}
            showBackLink={isRespondent}
          />
        )}

        {state.kind === "open" && !holdQuestions && (
          <RespondentForm
            form={state.form}
            mode="live"
            onSubmitted={(response) => {
              setState({ kind: "submitted", form: state.form, response });
              window.scrollTo({ top: 0 });
            }}
          />
        )}

        {state.kind === "submitted" && (
          <>
            <SubmissionConfirmation
              formTitle={state.form.title}
              submittedAt={state.response.submitted_at}
              anonymous={state.form.settings.anonymous}
              thankYouMessage={state.form.settings.thank_you_message}
              settings={state.form.settings}
            />
            {isRespondent && (
              <div className="pb-12 text-center">
                <Link
                  href="/forms"
                  className="inline-flex h-11 items-center justify-center rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white transition hover:bg-[#0a1580]"
                >
                  Back to my forms
                </Link>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
