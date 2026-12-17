/*
 * AI analysis of a form's responses (BE2-22).
 * PROPOSED CONTRACT — not on the backend yet. See src/lib/insights-api.ts.
 */

export type Sentiment = "positive" | "neutral" | "negative";

/** The sentiment of one text answer: response + question identify it. */
export interface AnswerSentiment {
  responseId: string;
  questionId: string;
  sentiment: Sentiment;
}

/**
 * What the results page knows about the analysis. Every kind except
 * "ready" still lets the page show charts and answers as normal.
 *
 * - loading:     first request in flight
 * - pending:     the server is still analysing (we keep checking)
 * - slow:        still pending after our patience ran out (user can retry)
 * - ready:       done
 * - failed:      the server tried and gave up
 * - unavailable: the analysis service is not set up (endpoint missing / off)
 * - error:       we could not reach it this time (user can retry)
 */
export type InsightsState =
  | { kind: "loading" }
  | { kind: "pending" }
  | { kind: "slow" }
  | {
      kind: "ready";
      summary: string | null;
      themes: string[];
      sentiments: AnswerSentiment[];
      generatedAt: string | null; // ISO
      /** true = made up in the browser (mock mode), not by the AI service */
      preview: boolean;
    }
  | { kind: "failed" }
  | { kind: "unavailable" }
  | { kind: "error" };
