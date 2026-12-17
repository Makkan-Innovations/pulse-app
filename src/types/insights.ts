/*
 * AI analysis of a form's written answers (BE2-22).
 * GET / POST /forms/{id}/analysis. See src/lib/insights-api.ts.
 */

export type Sentiment = "positive" | "neutral" | "negative";

export type SentimentCounts = Record<Sentiment, number>;

/** Answers grouped under a keyword label, e.g. "Checkout & Failing". */
export interface InsightTheme {
  label: string;
  count: number;
  /** Example answers in this theme, word for word */
  answers: string[];
}

/** A strongly negative answer, for the "Needs attention" list. */
export interface FlaggedAnswer {
  text: string;
  /** How sure the model is it's negative, 0–1 */
  score: number;
}

/** The analysis of one short-text or long-text question. */
export interface QuestionInsights {
  questionId: string;
  label: string;
  answerCount: number;
  /** 0 = no text answers yet */
  analysedCount: number;
  sentiment: SentimentCounts;
  /** Sentences copied from real answers, never written by the AI */
  summary: string | null;
  highlights: string[];
  themes: InsightTheme[];
  /** Up to 10, most negative first */
  flaggedNegative: FlaggedAnswer[];
}

export interface FormAnalysis {
  id: string;
  createdAt: string; // ISO
  /** New responses have come in since it was run */
  stale: boolean;
  responseCount: number;
  /** "mock" = the ML service's test mode: keyword-based, not accurate */
  mode: "mock" | "live";
  sentiment: SentimentCounts;
  /** Only short-text and long-text questions; empty if the form has none */
  questions: QuestionInsights[];
}

/**
 * What the results page knows about the analysis. The charts and answers
 * below the panel work the same whatever this is.
 *
 * - loading:  first GET in flight
 * - error:    the GET failed (user can retry)
 * - disabled: AI summaries are switched off on the server
 * - ready:    the latest saved analysis, or null if it has never been run
 */
export type InsightsState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "disabled" }
  | { kind: "ready"; analysis: FormAnalysis | null };
