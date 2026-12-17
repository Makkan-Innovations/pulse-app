import type { ReactNode } from "react";
import { RefreshCw, Sparkles } from "lucide-react";

import { AnalysisPendingState } from "@/components/results/analysis-pending-state";
import { SENTIMENT_META } from "@/components/results/sentiment-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/answer-format";
import type { InsightsState, Sentiment } from "@/types/insights";

const SENTIMENTS: Sentiment[] = ["positive", "neutral", "negative"];

/** What a screen reader hears when the panel changes (it is a live region). */
const STATUS_TEXT: Record<InsightsState["kind"], string> = {
  loading: "Loading the AI summary.",
  pending: "Analysing responses.",
  slow: "The analysis is taking longer than usual.",
  ready: "AI summary ready.",
  failed: "The analysis could not be completed.",
  unavailable: "AI summaries are not available.",
  error: "Could not load the AI summary.",
};

function RetryButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
    >
      <RefreshCw className="h-4 w-4" aria-hidden="true" />
      {children}
    </button>
  );
}

/** Stacked bar + counts: how many written answers were positive/neutral/negative. */
function SentimentBreakdown({ counts }: { counts: Record<Sentiment, number> }) {
  const total = counts.positive + counts.neutral + counts.negative;
  if (total === 0) {
    return (
      <p className="text-sm text-slate-600">
        No written answers to label yet. Sentiment is only given for short and long text answers.
      </p>
    );
  }

  return (
    <div>
      <p className="mb-2 text-sm text-slate-600">
        Sentiment of {total} written {total === 1 ? "answer" : "answers"}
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

/**
 * The AI summary at the top of the Summary tab (FE-20). It never blocks
 * the page: every state other than "ready" is a short note, and the
 * charts below work the same either way.
 */
export function AiInsightsPanel({
  insights,
  onRetry,
}: {
  insights: InsightsState;
  onRetry: () => void;
}) {
  let body: ReactNode;

  switch (insights.kind) {
    case "loading":
      body = (
        <div className="space-y-2" aria-hidden="true">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      );
      break;
    case "pending":
      body = <AnalysisPendingState />;
      break;
    case "slow":
      body = (
        <>
          <p className="text-sm text-slate-700">
            The analysis is taking longer than usual. Everything else on this page is up to date.
          </p>
          <RetryButton onClick={onRetry}>Check again</RetryButton>
        </>
      );
      break;
    case "failed":
      body = (
        <>
          <p className="text-sm text-slate-700">
            The AI could not analyse these responses. Your data is fine; only the summary is missing.
          </p>
          <RetryButton onClick={onRetry}>Try again</RetryButton>
        </>
      );
      break;
    case "error":
      body = (
        <>
          <p className="text-sm text-slate-700">
            Could not load the AI summary. Check your connection; the rest of the page is unaffected.
          </p>
          <RetryButton onClick={onRetry}>Try again</RetryButton>
        </>
      );
      break;
    case "unavailable":
      body = (
        <p className="text-sm text-slate-600">
          AI summaries and sentiment are not switched on yet. Everything else on this page works as
          normal.
        </p>
      );
      break;
    case "ready": {
      const counts = { positive: 0, neutral: 0, negative: 0 };
      for (const s of insights.sentiments) counts[s.sentiment]++;
      body = (
        <div className="space-y-5">
          <p className="max-w-3xl text-[15px] leading-relaxed text-slate-800">
            {insights.summary ?? "No written summary was produced for these responses."}
          </p>
          {insights.themes.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Common themes</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {insights.themes.map((theme) => (
                  <li key={theme} className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700">
                    {theme}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <SentimentBreakdown counts={counts} />
        </div>
      );
      break;
    }
  }

  const isReady = insights.kind === "ready";

  return (
    <section
      aria-labelledby="ai-summary-heading"
      className={`rounded-2xl border p-5 shadow-sm sm:p-6 ${
        insights.kind === "unavailable" ? "border-slate-200 bg-slate-50" : "border-[#d5dcfa] bg-white"
      }`}
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Sparkles className="h-5 w-5 text-[#050d63]" aria-hidden="true" />
        <h2 id="ai-summary-heading" className="text-base font-semibold text-slate-900">
          AI summary
        </h2>
        {isReady && insights.preview && (
          <span
            className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200"
            title="Made in the browser from a word list, not by the AI service"
          >
            Preview, not AI
          </span>
        )}
        {isReady && insights.generatedAt && (
          <span className="text-xs text-slate-500 sm:ml-auto">
            Generated {formatDateTime(insights.generatedAt)}
          </span>
        )}
      </div>

      {/* Announces state changes (e.g. pending → ready) without moving focus */}
      <p role="status" className="sr-only">
        {STATUS_TEXT[insights.kind]}
      </p>

      {body}
    </section>
  );
}
