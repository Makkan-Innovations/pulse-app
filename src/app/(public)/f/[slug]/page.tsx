"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { WifiOff, Lock } from "lucide-react";

import { AlreadyRespondedState } from "@/components/respondent/already-responded-state";
import { ClosedFormState } from "@/components/respondent/closed-form-state";
import { FormStateScreen } from "@/components/respondent/form-state-screen";
import { PublicFormHeader } from "@/components/respondent/public-form-header";
import { RespondentForm } from "@/components/respondent/respondent-form";
import { SubmissionConfirmation } from "@/components/respondent/submission-confirmation";
import { useAuth } from "@/components/auth-provider";
import { PublicFormSkeleton } from "@/components/shared/loading-state";
import { ApiError } from "@/lib/api-client";
import { getFormBySlug, getMyStatus, isFormClosed } from "@/lib/forms-api";
import type { Form, FormResponse, RespondentStatus } from "@/types/form";

type PageState =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error" }
  | { kind: "closed"; form: Form }
  | { kind: "open"; form: Form }
  | { kind: "already-responded"; form: Form; status: RespondentStatus }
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
    getMyStatus(openForm.form_id).then((status) => {
      if (cancelled) return;
      if (status?.reason === "already_responded") {
        setState({ kind: "already-responded", form: openForm, status });
      } else if (status?.reason === "form_closed" || status?.reason === "deadline_passed") {
        // Closed on the server since the page loaded (or clocks disagree)
        setState({ kind: "closed", form: openForm });
      }
      setCheckedFormId(openForm.form_id);
    });
    return () => {
      cancelled = true;
    };
  }, [openForm, needsResponseCheck, authLoading, user]);

  const anonymous = "form" in state ? state.form.settings.anonymous : false;
  const isRespondent = user?.role?.toLowerCase() === "respondent";
  const viewHref = `/f/${encodeURIComponent(slug)}/view`;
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

        {/* GET /forms/share/{slug} only returns PUBLISHED forms: a closed
            form and a mistyped link both come back as the same 404
            ("Published form not found"). The message has to be true for
            both, so it leads with closing — the usual reason a link that
            used to work stops. Once the API returns closed forms, they
            show <ClosedFormState> below instead. */}
        {state.kind === "not-found" && (
          <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-14 text-center sm:py-20">
            <span className="flex h-18 w-18 items-center justify-center rounded-3xl bg-amber-50 text-amber-500">
              <Lock className="h-8 w-8" aria-hidden="true" />
            </span>

            <h1 className="text-[26px] font-semibold tracking-tight text-slate-900 sm:text-[32px]">
              This form isn&rsquo;t accepting responses.
            </h1>

            <p className="text-base text-slate-500">
              It may have closed and stopped accepting responses, or the link may
              be incorrect. Contact the person who shared it with you if you think
              it should be open.
            </p>
          </div>
        )}

        {state.kind === "error" && (
          <FormStateScreen
            tone="neutral"
            icon={<WifiOff className="h-8 w-8" aria-hidden="true" />}
            title="This form did not load."
          >
            <p className="text-base text-slate-500">Check your connection and reload the page.</p>
          </FormStateScreen>
        )}

        {state.kind === "closed" && (
          <ClosedFormState deadline={state.form.settings.deadline} />
        )}

        {state.kind === "already-responded" && (
          <AlreadyRespondedState
            formTitle={state.form.title}
            settings={state.form.settings}
            status={state.status}
            viewHref={viewHref}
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
              viewHref={viewHref}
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
