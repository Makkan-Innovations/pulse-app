"use client";

import { useState } from "react";

import { ResponseDetailSheet } from "@/components/results/response-detail-sheet";
import { SentimentBadge } from "@/components/results/sentiment-badge";
import type { SentimentLookup } from "@/components/results/results-summary";
import { formatAnswer, formatDateTime } from "@/lib/answer-format";
import type { Form, FormResponse } from "@/types/form";

/**
 * One row per response, one column per question. Scrolls sideways on
 * phones. "View" opens the full response, with respondent details kept
 * separate from the answers (and hidden entirely on anonymous forms).
 */
export function IndividualResponses({
  form,
  responses,
  sentimentOf,
}: {
  form: Form;
  responses: FormResponse[];
  sentimentOf?: SentimentLookup;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  // Identity is only ever shown on forms that record who responds
  const showRespondent = !form.settings.anonymous;

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <p className="border-b border-slate-100 px-5 py-3 text-xs text-slate-500">
          {responses.length} {responses.length === 1 ? "response" : "responses"}, newest first
          <span className="sm:hidden"> · scroll sideways to see every question</span>
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-160 text-left text-sm">
            <caption className="sr-only">Individual responses to {form.title}</caption>
            <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th scope="col" className="px-5 py-3 font-semibold">#</th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  <span className="sr-only">Details</span>
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">Submitted</th>
                {showRespondent && (
                  <th scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">Respondent</th>
                )}
                {form.questions.map((q) => (
                  <th
                    key={q.id}
                    scope="col"
                    title={q.label}
                    className="max-w-56 min-w-40 truncate px-4 py-3 font-semibold normal-case tracking-normal"
                  >
                    {q.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {responses.map((response, index) => (
                <tr key={response.id} className="align-top hover:bg-slate-50">
                  <td className="px-5 py-4 font-medium tabular-nums text-slate-900">
                    {responses.length - index}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setOpenIndex(index)}
                      className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#050d63]"
                    >
                      View<span className="sr-only"> response {responses.length - index}</span>
                    </button>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 text-slate-500">
                    {formatDateTime(response.submitted_at)}
                  </td>
                  {showRespondent && (
                    <td className="max-w-48 px-4 py-4 text-slate-700">
                      <p className="truncate font-medium" title={response.respondent?.name}>
                        {response.respondent?.name || response.respondent?.email || "—"}
                      </p>
                      {response.respondent?.name && response.respondent.email && (
                        <p className="truncate text-xs text-slate-500" title={response.respondent.email}>
                          {response.respondent.email}
                        </p>
                      )}
                    </td>
                  )}
                  {form.questions.map((q) => {
                    const answer = response.answers.find((a) => a.questionId === q.id);
                    const text = formatAnswer(q, answer?.value);
                    const sentiment = answer && sentimentOf?.(response.id, q.id);
                    return (
                      <td key={q.id} className="max-w-56 px-4 py-4 text-slate-700">
                        <p className="line-clamp-3 break-words" title={text}>
                          {text}
                        </p>
                        {sentiment && (
                          <div className="mt-1.5">
                            <SentimentBadge sentiment={sentiment} />
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <ResponseDetailSheet
        form={form}
        response={openIndex === null ? null : responses[openIndex] ?? null}
        number={openIndex === null ? 0 : responses.length - openIndex}
        onOpenChange={(open) => {
          if (!open) setOpenIndex(null);
        }}
        sentimentOf={sentimentOf}
      />
    </>
  );
}
