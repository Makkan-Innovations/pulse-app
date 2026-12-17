"use client";

import { EyeOff, UserRound } from "lucide-react";

import { SentimentBadge } from "@/components/results/sentiment-badge";
import type { SentimentLookup } from "@/components/results/results-summary";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { formatAnswer, formatDateTime } from "@/lib/answer-format";
import type { Form, FormResponse } from "@/types/form";

/**
 * One response, opened from the Individual responses table. Splits who sent
 * it (Respondent + submission details) from what they said (Response).
 *
 * Anonymous forms never show identifying details here, even if the API
 * were to send them: the form promised respondents it would not.
 */
export function ResponseDetailSheet({
  form,
  response,
  number,
  onOpenChange,
  sentimentOf,
}: {
  form: Form;
  response: FormResponse | null;
  /** The response's number as shown in the table (#1 = oldest). */
  number: number;
  onOpenChange: (open: boolean) => void;
  sentimentOf?: SentimentLookup;
}) {
  const anonymous = form.settings.anonymous;
  const respondent = anonymous ? undefined : response?.respondent;

  return (
    <Sheet open={response !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto bg-white p-0 sm:max-w-lg">
        {response && (
          <>
            <div className="border-b border-slate-200 px-6 py-5 pr-12">
              <SheetTitle className="text-lg font-semibold text-slate-900">Response #{number}</SheetTitle>
              <SheetDescription className="mt-1 break-words text-sm text-slate-500">
                {form.title}
              </SheetDescription>
            </div>

            <section aria-labelledby="response-detail-respondent" className="border-b border-slate-200 px-6 py-5">
              <h3
                id="response-detail-respondent"
                className="text-xs font-semibold uppercase tracking-wider text-slate-500"
              >
                Respondent
              </h3>
              {anonymous ? (
                <p className="mt-3 flex items-start gap-2.5 text-sm text-slate-600">
                  <EyeOff className="mt-0.5 h-4 w-4 flex-none text-slate-500" aria-hidden="true" />
                  Anonymous response. This form does not record who answered.
                </p>
              ) : respondent && (respondent.name || respondent.email) ? (
                <div className="mt-3 flex items-start gap-3">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#e4e9fd] text-[#050d63]">
                    <UserRound className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <dl className="min-w-0 text-sm">
                    <dt className="sr-only">Name</dt>
                    <dd className="break-words font-semibold text-slate-900">{respondent.name || "Name not provided"}</dd>
                    <dt className="sr-only">Email</dt>
                    <dd className="break-words text-slate-600">{respondent.email || "Email not provided"}</dd>
                  </dl>
                </div>
              ) : (
                <p className="mt-3 text-sm text-slate-600">
                  Respondent details are not available for this response.
                </p>
              )}

              <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-slate-500">Submitted</dt>
                <dd className="text-slate-900">{formatDateTime(response.submitted_at)}</dd>
                <dt className="text-slate-500">Answered</dt>
                <dd className="text-slate-900">
                  {response.answers.length} of {form.questions.length} questions
                </dd>
              </dl>
            </section>

            <section aria-labelledby="response-detail-answers" className="px-6 py-5">
              <h3
                id="response-detail-answers"
                className="text-xs font-semibold uppercase tracking-wider text-slate-500"
              >
                Response
              </h3>
              <ol className="mt-3 space-y-4">
                {form.questions.map((question, index) => {
                  const answer = response.answers.find((a) => a.questionId === question.id);
                  const sentiment = answer && sentimentOf?.(response.id, question.id);
                  return (
                    <li key={question.id} className="rounded-xl border border-slate-200 p-4">
                      <p className="break-words text-sm font-semibold text-slate-900">
                        <span className="text-slate-500">{index + 1}. </span>
                        {question.label || "Untitled question"}
                      </p>
                      <p
                        className={`mt-1.5 whitespace-pre-wrap break-words text-sm ${
                          answer ? "text-slate-700" : "italic text-slate-500"
                        }`}
                      >
                        {answer ? formatAnswer(question, answer.value) : "No answer"}
                      </p>
                      {sentiment && (
                        <div className="mt-2">
                          <SentimentBadge sentiment={sentiment} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
