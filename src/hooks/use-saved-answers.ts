"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { clearAnswerDraft, loadAnswerDraft, saveAnswerDraft, type AnswerDraft } from "@/lib/answer-drafts";
import type { AnswerValue, Form } from "@/types/form";

/** Wait this long after the last change before writing to localStorage. */
const SAVE_DELAY_MS = 400;

/**
 * The respondent's answers, saved to this browser as they type and
 * restored when they come back (see lib/answer-drafts.ts).
 *
 * `enabled: false` (the builder preview) makes this a plain useState.
 *
 * Restoring happens in useState's initialiser rather than an effect:
 * RespondentForm only mounts in the browser, after the form has loaded,
 * so localStorage is available on the very first render and the fields
 * start filled — no flash of empty inputs.
 */
export function useSavedAnswers({
  form,
  owner,
  enabled,
}: {
  form: Form;
  /** Whose answers these are: the user's id, or "guest" */
  owner: string;
  enabled: boolean;
}) {
  const [restored] = useState<AnswerDraft | null>(() =>
    enabled ? loadAnswerDraft(form, owner) : null,
  );
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>(
    () => restored?.answers ?? {},
  );

  // Set by discard(): once submitted, a save that was still waiting must
  // not write the answers back
  const discarded = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    const save = () => {
      if (!discarded.current) saveAnswerDraft(form, owner, answers);
    };
    const timer = setTimeout(save, SAVE_DELAY_MS);
    // Closing or leaving the tab cancels timers, so save straight away
    window.addEventListener("pagehide", save);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", save);
    };
  }, [enabled, form, owner, answers]);

  /** Forget the saved copy for good (call after a successful submit). */
  const discard = useCallback(() => {
    discarded.current = true;
    clearAnswerDraft(form.form_id, owner);
  }, [form.form_id, owner]);

  return { answers, setAnswers, restored, discard };
}
