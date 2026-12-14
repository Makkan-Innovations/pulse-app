"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { EyeOff, SearchX } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import { FormStateScreen } from "@/components/respondent/form-state-screen";
import { PublicFormHeader } from "@/components/respondent/public-form-header";
import { BarList } from "@/components/results/response-chart";
import { PublicFormSkeleton } from "@/components/shared/loading-state";
import { ApiError } from "@/lib/api-client";
import { formatAnswer, formatDateTime } from "@/lib/answer-format";
import { getFormBySlug, getMyResponses, getRespondentResults } from "@/lib/forms-api";
import type { Form, OwnResponse, RespondentResults } from "@/types/form";

/*
 * What a respondent may see after answering: their own answers and/or the
 * form's overall results, each only if the owner switched it on. The API
 * enforces the rules (403/401); this page explains whatever it says.
 */

type Section<T> =
  | { kind: "off" } // the owner has not shared this
  | { kind: "loading" }
  | { kind: "ready"; data: T }
  | { kind: "sign-in" }
  | { kind: "refused"; message: string }
  | { kind: "error" };

type PageState =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error" }
  | { kind: "ready"; form: Form };

function sectionError<T>(err: unknown): Section<T> {
  if (err instanceof ApiError && err.status === 401) return { kind: "sign-in" };
  if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
    return { kind: "refused", message: err.message };
  }
  return { kind: "error" };
}

export default function RespondentViewPage() {
  const { slug } = useParams<{ slug: string }>();
  const pathname = usePathname();
  const { user, isLoading: authLoading } = useAuth();
  const [state, setState] = useState<PageState>({ kind: "loading" });
  const [answers, setAnswers] = useState<Section<OwnResponse[]>>({ kind: "loading" });
  const [results, setResults] = useState<Section<RespondentResults>>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    getFormBySlug(slug)
      .then((form) => {
        if (!cancelled) setState({ kind: "ready", form });
      })
      .catch((err) => {
        if (cancelled) return;
        setState(err instanceof ApiError && err.status === 404 ? { kind: "not-found" } : { kind: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const form = state.kind === "ready" ? state.form : null;

  useEffect(() => {
    if (!form || authLoading) return;
    let cancelled = false;
    const { settings } = form;

    const ownAllowed = Boolean(settings.show_own_answers) && !settings.anonymous;
    const ownRequest: Promise<Section<OwnResponse[]>> = !ownAllowed
      ? Promise.resolve({ kind: "off" })
      : !user
        ? Promise.resolve({ kind: "sign-in" })
        : getMyResponses(form.form_id).then(
            (data): Section<OwnResponse[]> => ({ kind: "ready", data }),
            (err) => sectionError<OwnResponse[]>(err),
          );

    const resultsRequest: Promise<Section<RespondentResults>> = !settings.show_results_to_respondents
      ? Promise.resolve({ kind: "off" })
      : getRespondentResults(form.form_id, !settings.anonymous).then(
          (data): Section<RespondentResults> => ({ kind: "ready", data }),
          (err) => sectionError<RespondentResults>(err),
        );

    Promise.all([ownRequest, resultsRequest]).then(([own, totals]) => {
      if (cancelled) return;
      setAnswers(own);
      setResults(totals);
    });
    return () => {
      cancelled = true;
    };
  }, [form, authLoading, user]);

  const signInHref = `/signin?next=${encodeURIComponent(pathname)}`;

  return (
    <div className="min-h-screen w-full bg-slate-50">
      <PublicFormHeader anonymous={form?.settings.anonymous ?? false} />
      <main className="mx-auto flex w-full max-w-180 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        {state.kind === "loading" && <PublicFormSkeleton />}

        {state.kind === "not-found" && (
          <FormStateScreen
            tone="neutral"
            icon={<SearchX className="h-8 w-8" aria-hidden="true" />}
            title="We could not find this form."
          >
            <p className="text-base text-slate-500">The link may be mistyped, or the form may have been removed.</p>
          </FormStateScreen>
        )}

        {state.kind === "error" && (
          <FormStateScreen tone="neutral" icon={<SearchX className="h-8 w-8" aria-hidden="true" />} title="This page did not load.">
            <p className="text-base text-slate-500">Check your connection and reload the page.</p>
          </FormStateScreen>
        )}

        {form && (
          <>
            <title>{`${form.title || "Form"}: your answers and results | Pulse`}</title>
            <div>
              <h1 className="break-words text-[26px] font-semibold tracking-tight text-slate-900 sm:text-[32px]">
                {form.title || "Untitled form"}
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">What the form owner has chosen to share with respondents.</p>
            </div>

            {answers.kind === "off" && results.kind === "off" && (
              <FormStateScreen
                tone="neutral"
                icon={<EyeOff className="h-8 w-8" aria-hidden="true" />}
                title="Nothing has been shared for this form."
              >
                <p className="text-base text-slate-500">
                  The form owner keeps answers and results private. Your response was still recorded.
                </p>
              </FormStateScreen>
            )}

            {answers.kind !== "off" && (
              <Panel title="Your answers">
                <SectionBody section={answers} signInHref={signInHref} what="your answers">
                  {(responses) => <OwnAnswers form={form} responses={responses} />}
                </SectionBody>
              </Panel>
            )}

            {results.kind !== "off" && (
              <Panel title="Overall results">
                <SectionBody section={results} signInHref={signInHref} what="the results">
                  {(data) => <ResultsTotals results={data} />}
                </SectionBody>
              </Panel>
            )}

            {user?.role?.toLowerCase() === "respondent" && (
              <Link
                href="/forms"
                className="inline-flex h-11 w-fit items-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
              >
                Back to my forms
              </Link>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function SectionBody<T>({
  section,
  signInHref,
  what,
  children,
}: {
  section: Section<T>;
  signInHref: string;
  what: string;
  children: (data: T) => ReactNode;
}) {
  switch (section.kind) {
    case "loading":
      return <p role="status" className="text-sm text-slate-500">Loading {what}…</p>;
    case "sign-in":
      return (
        <div className="flex flex-col items-start gap-3 text-sm text-slate-600">
          <p>Sign in with the account you answered with to see {what}.</p>
          <Link
            href={signInHref}
            className="inline-flex h-10 items-center rounded-xl bg-[#050d63] px-4 text-sm font-semibold text-white hover:bg-[#0a1580]"
          >
            Sign in
          </Link>
        </div>
      );
    case "refused":
      return <p className="text-sm text-slate-600">{section.message}</p>;
    case "error":
      return <p role="alert" className="text-sm text-red-600">Could not load {what}. Reload the page to try again.</p>;
    case "ready":
      return <>{children(section.data)}</>;
    default:
      return null;
  }
}

function OwnAnswers({ form, responses }: { form: Form; responses: OwnResponse[] }) {
  if (responses.length === 0) {
    return <p className="text-sm text-slate-600">We could not find a response from your account for this form.</p>;
  }
  return (
    <div className="flex flex-col gap-6">
      {responses.map((response, index) => (
        <div key={response.id}>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {responses.length > 1 ? `Response ${responses.length - index} · ` : ""}
            Submitted {formatDateTime(response.submitted_at)}
          </p>
          <ol className="mt-3 space-y-3">
            {response.answers.map((answer) => {
              const question = form.questions.find((q) => q.id === answer.questionId);
              return (
                <li key={answer.questionId} className="rounded-xl border border-slate-200 p-4">
                  <p className="break-words text-sm font-semibold text-slate-900">{answer.label}</p>
                  <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-slate-700">
                    {question ? formatAnswer(question, answer.value) : String(answer.value)}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}

function ResultsTotals({ results }: { results: RespondentResults }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-600">
        {results.response_count} {results.response_count === 1 ? "response" : "responses"} in total. Only totals
        are shared: written answers, files and names stay private.
      </p>
      {results.questions.map((q) => (
        <div key={q.question_id} className="rounded-xl border border-slate-200 p-4">
          <p className="break-words text-sm font-semibold text-slate-900">{q.label}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {q.answer_count} {q.answer_count === 1 ? "answer" : "answers"}
          </p>
          <div className="mt-3">
            {q.type === "multiple_choice" && q.option_counts ? (
              <BarList
                rows={q.option_counts.map((o) => ({ label: o.option, count: o.count }))}
                total={q.answer_count}
              />
            ) : q.type === "rating" ? (
              <p className="text-sm text-slate-700">
                {q.average != null ? (
                  <>
                    Average <b className="font-semibold text-slate-900">{q.average.toFixed(1)}</b>
                    {q.min != null && q.max != null && ` (lowest ${q.min}, highest ${q.max})`}
                  </>
                ) : (
                  "No ratings yet."
                )}
              </p>
            ) : (
              <p className="text-sm text-slate-500">Individual answers to this question are not shared.</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
