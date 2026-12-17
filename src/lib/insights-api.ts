import { ApiError, apiRequest } from "@/lib/api-client";
import { getFormById, getFormResponses } from "@/lib/forms-api";
import type {
  FlaggedAnswer,
  FormAnalysis,
  InsightTheme,
  QuestionInsights,
  Sentiment,
  SentimentCounts,
} from "@/types/insights";

/*
 * AI summary + sentiment for a form's written answers (BE2-22).
 * Form owner or admin only; respondents get 403.
 *
 *   GET  /forms/{id}/analysis  → the latest saved analysis. Fast: never runs the model.
 *   POST /forms/{id}/analysis  → runs a new one, saves and returns it (same shape).
 *                                Up to a minute on big forms or while the ML
 *                                service wakes up.
 *   200 → { enabled: boolean, analysis: ApiAnalysis | null }
 *   POST 502 → the ML service is unavailable; 503 → AI summaries are switched off.
 */

const USE_MOCK_API = process.env.NEXT_PUBLIC_USE_MOCK_API === "true";

/** The GET is a plain read, so give up quickly. */
const GET_TIMEOUT_MS = 15_000;
/** Running can take a minute (more if the ML service is asleep). */
const RUN_TIMEOUT_MS = 150_000;

interface ApiSentiment {
  positive?: number;
  neutral?: number;
  negative?: number;
}

interface ApiQuestionAnalysis {
  questionId: string;
  label?: string;
  type?: string;
  answerCount?: number;
  analysedCount?: number;
  sentiment?: ApiSentiment;
  summary?: string | null;
  highlights?: string[];
  themes?: { label: string; count?: number; answers?: string[] }[];
  flaggedNegative?: { text: string; score?: number }[];
}

interface ApiAnalysis {
  id: string;
  createdAt: string;
  stale?: boolean;
  responseCount?: number;
  mode?: string;
  sentiment?: ApiSentiment;
  questions?: ApiQuestionAnalysis[];
}

interface ApiAnalysisResult {
  enabled: boolean;
  analysis: ApiAnalysis | null;
}

/** What the panel gets back: null analysis = switched on but never run. */
export type AnalysisResult = { enabled: false } | { enabled: true; analysis: FormAnalysis | null };

const count = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

function sentimentFromApi(s: ApiSentiment | undefined): SentimentCounts {
  return { positive: count(s?.positive), neutral: count(s?.neutral), negative: count(s?.negative) };
}

function questionFromApi(q: ApiQuestionAnalysis): QuestionInsights {
  return {
    questionId: q.questionId,
    label: q.label?.trim() || "Untitled question",
    answerCount: count(q.answerCount),
    analysedCount: count(q.analysedCount),
    sentiment: sentimentFromApi(q.sentiment),
    summary: q.summary?.trim() || null,
    highlights: (q.highlights ?? []).filter((h) => typeof h === "string" && h.trim()),
    themes: (q.themes ?? []).map(
      (t): InsightTheme => ({ label: t.label, count: count(t.count), answers: t.answers ?? [] }),
    ),
    flaggedNegative: (q.flaggedNegative ?? []).map(
      (f): FlaggedAnswer => ({ text: f.text, score: typeof f.score === "number" ? f.score : 0 }),
    ),
  };
}

function analysisFromApi(a: ApiAnalysis): FormAnalysis {
  return {
    id: a.id,
    createdAt: a.createdAt,
    stale: a.stale === true,
    responseCount: count(a.responseCount),
    // Only "live" is the real model; anything else is shown as a preview
    mode: a.mode === "live" ? "live" : "mock",
    sentiment: sentimentFromApi(a.sentiment),
    questions: (a.questions ?? []).map(questionFromApi),
  };
}

function resultFromApi(r: ApiAnalysisResult): AnalysisResult {
  if (!r.enabled) return { enabled: false };
  return { enabled: true, analysis: r.analysis ? analysisFromApi(r.analysis) : null };
}

/**
 * GET: the latest saved analysis. Throws ApiError on failure
 * (status 0 = network or timeout).
 */
export async function getFormAnalysis(formId: string): Promise<AnalysisResult> {
  if (USE_MOCK_API) return { enabled: true, analysis: mockSaved.get(formId) ?? null };
  try {
    const result = await apiRequest<ApiAnalysisResult>(`/forms/${formId}/analysis`, {
      signal: AbortSignal.timeout(GET_TIMEOUT_MS),
    });
    return resultFromApi(result);
  } catch (err) {
    // 503: switched off on the server, same as enabled: false
    if (err instanceof ApiError && err.status === 503) return { enabled: false };
    throw err;
  }
}

/**
 * POST: runs a new analysis and returns it. 503 means switched off
 * (returned as enabled: false); 502 and others are thrown.
 */
export async function runFormAnalysis(formId: string): Promise<AnalysisResult> {
  if (USE_MOCK_API) return mockRun(formId);
  try {
    const result = await apiRequest<ApiAnalysisResult>(`/forms/${formId}/analysis`, {
      method: "POST",
      signal: AbortSignal.timeout(RUN_TIMEOUT_MS),
    });
    return resultFromApi(result);
  } catch (err) {
    if (err instanceof ApiError && err.status === 503) return { enabled: false };
    throw err;
  }
}

/** A failed run, in words the person can act on. */
export function runErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 502) return "The analysis service is unavailable, try again shortly.";
    if (err.status === 0) return "Could not reach the server, or the analysis took too long. Try again.";
    if (err.status === 403) return "Only the form's owner or an admin can run the analysis.";
    if (err.status === 404) return "This form no longer exists. Reload the page.";
  }
  return "Could not run the analysis. Please try again.";
}

/* ---------- Mock mode (NEXT_PUBLIC_USE_MOCK_API=true) ---------- */

/*
 * Same shape as the real endpoint, mode "mock". Sentiment is a word list
 * and the "summary" is the first few answers, so the panel shows its
 * Preview badge. Kept in memory: a reload starts from "never run".
 */

const mockSaved = new Map<string, FormAnalysis>();

const POSITIVE = ["good", "great", "love", "excellent", "helpful", "clear", "easy", "enjoy", "thanks", "amazing", "useful", "well"];
const NEGATIVE = ["bad", "poor", "slow", "confusing", "hard", "hate", "difficult", "broken", "bug", "late", "worse", "unclear", "not", "failing"];

function guessSentiment(text: string): { sentiment: Sentiment; score: number } {
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  const score =
    words.filter((w) => POSITIVE.includes(w)).length - words.filter((w) => NEGATIVE.includes(w)).length;
  if (score > 0) return { sentiment: "positive", score: 0 };
  if (score < 0) return { sentiment: "negative", score: Math.min(0.99, 0.8 + 0.1 * -score) };
  return { sentiment: "neutral", score: 0 };
}

async function mockRun(formId: string): Promise<AnalysisResult> {
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const [form, responses] = await Promise.all([getFormById(formId), getFormResponses(formId)]);
  const total: SentimentCounts = { positive: 0, neutral: 0, negative: 0 };

  const questions = (form?.questions ?? [])
    .filter((q) => q.type === "short_text" || q.type === "long_text")
    .map((q): QuestionInsights => {
      const texts = responses.flatMap((r) =>
        r.answers
          .filter((a) => a.questionId === q.id && typeof a.value === "string" && a.value.trim())
          .map((a) => (a.value as string).trim()),
      );
      const sentiment: SentimentCounts = { positive: 0, neutral: 0, negative: 0 };
      const flagged: FlaggedAnswer[] = [];
      for (const text of texts) {
        const guess = guessSentiment(text);
        sentiment[guess.sentiment]++;
        total[guess.sentiment]++;
        if (guess.sentiment === "negative" && guess.score >= 0.85) flagged.push({ text, score: guess.score });
      }
      const highlights = texts.slice(0, 3);
      return {
        questionId: q.id,
        label: q.label?.trim() || "Untitled question",
        answerCount: texts.length,
        analysedCount: texts.length,
        sentiment,
        summary: highlights.length ? highlights.join(" ") : null,
        highlights,
        themes: [],
        flaggedNegative: flagged.sort((a, b) => b.score - a.score).slice(0, 10),
      };
    });

  const analysis: FormAnalysis = {
    id: `mock-${Date.now()}`,
    createdAt: new Date().toISOString(),
    stale: false,
    responseCount: responses.length,
    mode: "mock",
    sentiment: total,
    questions,
  };
  mockSaved.set(formId, analysis);
  return { enabled: true, analysis };
}
