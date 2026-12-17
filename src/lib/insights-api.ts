import { ApiError, apiRequest } from "@/lib/api-client";
import { getFormById, getFormResponses } from "@/lib/forms-api";
import type { AnswerSentiment, InsightsState, Sentiment } from "@/types/insights";

/*
 * AI summary + per-answer sentiment for a form's responses (BE2-22).
 *
 * ⚠️ PROPOSED CONTRACT — NOT ON THE BACKEND YET (Swagger checked 2026-12-05).
 * Update the path/fields here when BE2-22 ships; nothing else should change.
 *
 *   GET /forms/{formId}/analysis   (owner/admin, Bearer token)
 *   200 → {
 *     status: "PENDING" | "COMPLETED" | "FAILED",
 *     summary: string | null,          // a few sentences, plain text
 *     themes: string[],                // short phrases, most common first
 *     sentiments: { responseId, questionId, label: "POSITIVE" | "NEUTRAL" | "NEGATIVE" }[],
 *     generatedAt: string | null       // ISO
 *   }
 *   404 → no such route yet / 503 → analysis service switched off
 *
 * Analysis is slow (an AI model reads every answer), so the server is
 * expected to answer PENDING straight away and do the work in the
 * background; the page asks again every few seconds (use-form-insights.ts).
 */

const USE_MOCK_API = process.env.NEXT_PUBLIC_USE_MOCK_API === "true";

/** Give up on a single request after this long — it must never hang the panel. */
const REQUEST_TIMEOUT_MS = 15_000;

interface ApiAnalysis {
  status: "PENDING" | "COMPLETED" | "FAILED";
  summary: string | null;
  themes?: string[];
  sentiments?: { responseId: string; questionId: string; label: string }[];
  generatedAt: string | null;
}

/** One snapshot of the analysis. "loading", "slow" and "error" are the hook's job. */
export type InsightsSnapshot = Exclude<InsightsState, { kind: "loading" | "slow" | "error" }>;

function toSentiment(label: string): Sentiment | null {
  const l = label.toLowerCase();
  return l === "positive" || l === "neutral" || l === "negative" ? l : null;
}

/**
 * Throws ApiError for network problems and timeouts (status 0) and
 * unexpected server errors — the caller shows those as "try again".
 */
export async function getFormInsights(formId: string): Promise<InsightsSnapshot> {
  if (USE_MOCK_API) return mockInsights(formId);

  let analysis: ApiAnalysis;
  try {
    analysis = await apiRequest<ApiAnalysis>(`/forms/${formId}/analysis`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 501 || err.status === 503)) {
      return { kind: "unavailable" };
    }
    throw err;
  }

  if (analysis.status === "PENDING") return { kind: "pending" };
  if (analysis.status === "FAILED") return { kind: "failed" };

  return {
    kind: "ready",
    summary: analysis.summary,
    themes: analysis.themes ?? [],
    // Drop any label we don't recognise rather than showing it wrongly
    sentiments: (analysis.sentiments ?? []).flatMap((s) => {
      const sentiment = toSentiment(s.label);
      return sentiment ? [{ responseId: s.responseId, questionId: s.questionId, sentiment }] : [];
    }),
    generatedAt: analysis.generatedAt,
    preview: false,
  };
}

/* ---------- Mock mode (NEXT_PUBLIC_USE_MOCK_API=true) ---------- */

/*
 * Behaves like the proposed endpoint: "pending" for a few seconds, then
 * "ready". The sentiment is a crude word list, NOT AI, and the panel says
 * "Preview" so nobody mistakes it for real analysis.
 */

const MOCK_DELAY_MS = 6_000;
const mockStartedAt = new Map<string, number>();

const POSITIVE = ["good", "great", "love", "excellent", "helpful", "clear", "easy", "enjoy", "thanks", "amazing", "useful", "well"];
const NEGATIVE = ["bad", "poor", "slow", "confusing", "hard", "hate", "difficult", "broken", "bug", "late", "worse", "unclear", "not"];

function guessSentiment(text: string): Sentiment {
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const score =
    words.filter((w) => POSITIVE.includes(w)).length -
    words.filter((w) => NEGATIVE.includes(w)).length;
  return score > 0 ? "positive" : score < 0 ? "negative" : "neutral";
}

async function mockInsights(formId: string): Promise<InsightsSnapshot> {
  const started = mockStartedAt.get(formId) ?? Date.now();
  mockStartedAt.set(formId, started);
  if (Date.now() - started < MOCK_DELAY_MS) return { kind: "pending" };

  const [form, responses] = await Promise.all([getFormById(formId), getFormResponses(formId)]);
  const textIds = new Set(
    (form?.questions ?? [])
      .filter((q) => q.type === "short_text" || q.type === "long_text")
      .map((q) => q.id),
  );

  const sentiments: AnswerSentiment[] = responses.flatMap((r) =>
    r.answers
      .filter((a) => textIds.has(a.questionId) && typeof a.value === "string" && a.value.trim())
      .map((a) => ({
        responseId: r.id,
        questionId: a.questionId,
        sentiment: guessSentiment(a.value as string),
      })),
  );

  return {
    kind: "ready",
    summary: sentiments.length
      ? `Preview summary: ${responses.length} responses, ${sentiments.length} written answers. With the AI service connected, a written summary of what people said appears here.`
      : null,
    themes: [],
    sentiments,
    generatedAt: new Date().toISOString(),
    preview: true,
  };
}
