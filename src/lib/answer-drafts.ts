import type { AnswerValue, Form, FormQuestion } from "@/types/form";

/*
 * Unfinished answers, kept in this browser's localStorage so a refresh or
 * a closed tab doesn't wipe a half-filled form. Nothing here is sent to
 * the server.
 *
 * One entry per form AND per person ("owner" = user id, or "guest"), so
 * someone signing in on a shared computer doesn't see another person's
 * answers. Entries are removed on submit and expire after MAX_AGE_MS.
 *
 * File answers are never saved: the upload links the server returns are
 * signed and may expire, so restoring them could submit broken links.
 */

const KEY_PREFIX = "pulse:answers:";
// Long enough to come back to a job application, short enough that
// answers don't sit on a shared device indefinitely
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

interface StoredDraft {
  savedAt: string; // ISO date
  answers: Record<string, AnswerValue>;
}

export interface AnswerDraft {
  savedAt: string;
  answers: Record<string, AnswerValue>;
  /** How many questions got an answer back */
  count: number;
}

function storageKey(formId: string, owner: string) {
  return `${KEY_PREFIX}${formId}:${owner}`;
}

/**
 * localStorage can throw: private browsing, storage full, or blocked
 * inside a third-party iframe (the /embed widget). Saving answers is a
 * nice-to-have, so every failure is ignored rather than breaking the form.
 */
function safely<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

/**
 * Does a saved value still fit this question? The form may have been
 * edited since (an option renamed, a rating scale changed), so anything
 * that no longer fits is dropped instead of restored.
 */
function fitsQuestion(question: FormQuestion, value: unknown): value is AnswerValue {
  const config = question.config ?? {};
  switch (question.type) {
    case "short_text":
    case "long_text":
      return typeof value === "string";
    case "multiple_choice": {
      const options = config.options ?? [];
      if (config.allow_multiple_answers) {
        return Array.isArray(value) && value.every((v) => typeof v === "string" && options.includes(v));
      }
      return typeof value === "string" && options.includes(value);
    }
    case "rating":
      return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= (config.min ?? 1) &&
        value <= (config.max ?? 5)
      );
    case "file_upload":
      return false;
  }
}

/** Removes every saved draft (for any form) older than MAX_AGE_MS. */
function removeExpiredDrafts() {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (!key?.startsWith(KEY_PREFIX)) continue;
    const savedAt = safely(() => (JSON.parse(localStorage.getItem(key)!) as StoredDraft).savedAt, "");
    const age = Date.now() - new Date(savedAt).getTime();
    // NaN (unreadable entry) also fails "age <= MAX_AGE_MS"
    if (!(age <= MAX_AGE_MS)) localStorage.removeItem(key);
  }
}

/** The saved answers for this form and person, or null if there are none. */
export function loadAnswerDraft(form: Form, owner: string): AnswerDraft | null {
  return safely(() => {
    removeExpiredDrafts();
    const key = storageKey(form.form_id, owner);
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    const stored = JSON.parse(raw) as StoredDraft;
    if (!stored?.answers) return null;

    const answers: Record<string, AnswerValue> = {};
    for (const question of form.questions) {
      const value = stored.answers[question.id];
      if (value !== undefined && fitsQuestion(question, value)) answers[question.id] = value;
    }
    const count = Object.keys(answers).length;
    return count > 0 ? { savedAt: stored.savedAt, answers, count } : null;
  }, null);
}

/**
 * Saves the answers typed so far (files left out). Saving nothing — e.g.
 * after "Start over" — removes the entry instead of storing an empty one.
 */
export function saveAnswerDraft(form: Form, owner: string, answers: Record<string, AnswerValue>): void {
  safely(() => {
    const kept: Record<string, AnswerValue> = {};
    for (const question of form.questions) {
      const value = answers[question.id];
      if (question.type === "file_upload" || value === null || value === undefined) continue;
      if (typeof value === "string" && value.trim() === "") continue;
      if (Array.isArray(value) && value.length === 0) continue;
      kept[question.id] = value;
    }

    const key = storageKey(form.form_id, owner);
    if (Object.keys(kept).length === 0) {
      localStorage.removeItem(key);
      return;
    }
    const stored: StoredDraft = { savedAt: new Date().toISOString(), answers: kept };
    localStorage.setItem(key, JSON.stringify(stored));
  }, undefined);
}

export function clearAnswerDraft(formId: string, owner: string): void {
  safely(() => localStorage.removeItem(storageKey(formId, owner)), undefined);
}
