import type { ReactNode } from "react";
import { AlertTriangle, Loader2, RefreshCw, Sparkles } from "lucide-react";

import { AnalysisPendingState } from "@/components/results/analysis-pending-state";
import { SENTIMENT_META } from "@/components/results/sentiment-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/answer-format";
import type { FormAnalysis, InsightsState, QuestionInsights, Sentiment, SentimentCounts } from "@/types/insights";

const SENTIMENTS: Sentiment[] = ["positive", "neutral", "negative"];

const secondaryButton =
  "inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";
const primaryButton =
  "inline-flex h-10 items-center gap-2 rounded-xl bg-[#050d63] px-4 text-sm font-semibold text-white hover:bg-[#0a1580] disabled:cursor-not-allowed disabled:opacity-60";

/** Stacked bar + counts: how many written answers were positive/neutral/negative. */
function SentimentBreakdown({ counts, caption }: { counts: SentimentCounts; caption: string }) {
  const total = counts.positive + counts.neutral + counts.negative;
  if (total === 0) return null;

  return (
    <div>
      <p className="mb-2 text-sm text-slate-600">
        {caption} ({total} {total === 1 ? "answer" : "answers"})
      </p>
      {/* The bar is decoration; the list below says the same in words */}
      <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        {SENTIMENTS.map((s) =>
          counts[s] ? (
            <div key={s} className={SENTIMENT_META[s].bar} style={{ width: `${(counts[s] / total) * 100}%` }} />
          ) : null,
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {SENTIMENTS.map((s) => {
          const { label, Icon } = SENTIMENT_META[s];
          return (
            <li key={s} className="flex items-center gap-1.5 text-slate-700">
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
              <b className="font-semibold tabular-nums text-slate-900">{counts[s]}</b>
              <span className="text-slate-500">({Math.round((counts[s] / total) * 100)}%)</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** One short-text or long-text question: summary, themes, needs attention. */
function QuestionCard({ question }: { question: QuestionInsights }) {
  const { analysedCount, answerCount } = question;

  return (
    <article className="rounded-xl border border-slate-200 p-4 sm:p-5">
      <h3 className="font-semibold text-slate-900">{question.label}</h3>

      {analysedCount === 0 ? (
        <p className="mt-2 text-sm text-slate-600">No text answers yet.</p>
      ) : (
        <div className="mt-3 space-y-5">
          {analysedCount < answerCount && (
            <p className="text-xs text-slate-500">
              Based on the latest {analysedCount} of {answerCount} answers.
            </p>
          )}

          {question.summary && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Summary</h4>
              <blockquote className="mt-2 max-w-3xl border-l-2 border-[#d5dcfa] pl-3 text-[15px] leading-relaxed text-slate-800">
                {question.summary}
              </blockquote>
              <p className="mt-1 text-xs text-slate-500">Sentences taken word for word from the answers.</p>
            </div>
          )}

          {question.themes.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Common themes</h4>
              <ul className="mt-2 space-y-1.5">
                {question.themes.map((theme) => (
                  <li key={theme.label}>
                    <details className="group text-sm">
                      <summary className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-slate-200">
                        {theme.label}
                        <span className="tabular-nums text-slate-500">
                          {theme.count} {theme.count === 1 ? "answer" : "answers"}
                        </span>
                      </summary>
                      {theme.answers.length > 0 && (
                        <ul className="mt-2 ml-3 space-y-1 border-l border-slate-200 pl-3 text-slate-700">
                          {theme.answers.map((answer, i) => (
                            <li key={i}>&ldquo;{answer}&rdquo;</li>
                          ))}
                        </ul>
                      )}
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <SentimentBreakdown counts={question.sentiment} caption="Sentiment" />

          {question.flaggedNegative.length > 0 && (
            <div>
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-red-700">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Needs attention
              </h4>
              <ul className="mt-2 space-y-2">
                {question.flaggedNegative.map((flag, i) => (
                  <li
                    key={i}
                    className="flex items-start justify-between gap-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900"
                  >
                    <span>&ldquo;{flag.text}&rdquo;</span>
                    <span
                      className="shrink-0 text-xs tabular-nums text-red-700"
                      title="How sure the model is that this answer is negative"
                    >
                      {Math.round(flag.score * 100)}% negative
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function AnalysisResults({ analysis }: { analysis: FormAnalysis }) {
  if (analysis.questions.length === 0) {
    return (
      <p className="text-sm text-slate-600">
        This form has no short or long text questions, so there&rsquo;s nothing for the AI to summarise. The charts
        below cover the other questions.
      </p>
    );
  }
  return (
    <div className="space-y-5">
      {analysis.questions.length > 1 && (
        <SentimentBreakdown counts={analysis.sentiment} caption="Overall sentiment of written answers" />
      )}
      <div className="space-y-4">
        {analysis.questions.map((q) => (
          <QuestionCard key={q.questionId} question={q} />
        ))}
      </div>
    </div>
  );
}

/**
 * The AI summary at the top of the Summary tab. It never blocks the page:
 * the charts below work the same in every state.
 */
export function AiInsightsPanel({
  insights,
  isRunning,
  runError,
  onRun,
  onReload,
}: {
  insights: InsightsState;
  isRunning: boolean;
  runError: string | null;
  onRun: () => void;
  onReload: () => void;
}) {
  const analysis = insights.kind === "ready" ? insights.analysis : null;
  let body: ReactNode;
  let status: string;

  if (insights.kind === "loading") {
    status = "Loading the AI summary.";
    body = (
      <div className="space-y-2" aria-hidden="true">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    );
  } else if (insights.kind === "error") {
    status = "Could not load the AI summary.";
    body = (
      <>
        <p className="text-sm text-slate-700">
          Could not load the AI summary. Check your connection; the rest of the page is unaffected.
        </p>
        <button type="button" onClick={onReload} className={`mt-3 ${secondaryButton}`}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try again
        </button>
      </>
    );
  } else if (insights.kind === "disabled") {
    status = "AI summaries are not switched on.";
    body = (
      <p className="text-sm text-slate-600">
        AI summaries are not switched on. Everything else on this page works as normal.
      </p>
    );
  } else if (!analysis) {
    status = isRunning ? "Analysing responses." : "No analysis yet.";
    body = isRunning ? (
      <AnalysisPendingState />
    ) : (
      <>
        <p className="text-sm text-slate-700">
          Get a summary, common themes and sentiment for the written answers, plus a list of answers that need
          attention.
        </p>
        <button type="button" onClick={onRun} className={`mt-3 ${primaryButton}`}>
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Analyse responses
        </button>
      </>
    );
  } else {
    status = isRunning ? "Analysing responses again." : "AI summary ready.";
    body = (
      <>
        {analysis.stale && !isRunning && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <p>New responses since this was run.</p>
            <button
              type="button"
              onClick={onRun}
              className="inline-flex items-center gap-1.5 font-semibold underline hover:text-amber-950"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Re-run
            </button>
          </div>
        )}
        <AnalysisResults analysis={analysis} />
      </>
    );
  }

  return (
    <section
      aria-labelledby="ai-summary-heading"
      aria-busy={isRunning || undefined}
      className={`rounded-2xl border p-5 shadow-sm sm:p-6 ${
        insights.kind === "disabled" ? "border-slate-200 bg-slate-50" : "border-[#d5dcfa] bg-white"
      }`}
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Sparkles className="h-5 w-5 text-[#050d63]" aria-hidden="true" />
        <h2 id="ai-summary-heading" className="text-base font-semibold text-slate-900">
          AI summary
        </h2>
        {analysis?.mode === "mock" && (
          <span
            className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200"
            title="The analysis service is in test mode: sentiment is keyword-based and not accurate"
          >
            Preview
          </span>
        )}
        {analysis && (
          <div className="flex flex-wrap items-center gap-3 sm:ml-auto">
            <span className="text-xs text-slate-500">
              Analysed {formatDateTime(analysis.createdAt)} · {analysis.responseCount}{" "}
              {analysis.responseCount === 1 ? "response" : "responses"}
            </span>
            <button type="button" onClick={onRun} disabled={isRunning} className={secondaryButton}>
              {isRunning ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              {isRunning ? "Analysing…" : "Re-run"}
            </button>
          </div>
        )}
      </div>

      {/* Announces state changes without moving focus */}
      <p role="status" className="sr-only">
        {status}
      </p>

      {runError && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {runError}
        </p>
      )}

      {isRunning && analysis && (
        <p className="mb-4 text-sm text-slate-600">
          Running a new analysis. This can take a minute; the results below are from the last run.
        </p>
      )}

      {body}
    </section>
  );
}
