"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { getFormAnalysis, runErrorMessage, runFormAnalysis, type AnalysisResult } from "@/lib/insights-api";
import type { InsightsState } from "@/types/insights";

function toState(result: AnalysisResult): InsightsState {
  return result.enabled ? { kind: "ready", analysis: result.analysis } : { kind: "disabled" };
}

/**
 * The AI analysis for the results page. Loads the latest saved analysis
 * on its own (the rest of the page never waits for it); `run` asks the
 * server for a new one, which can take a minute.
 *
 * `enabled: false` (e.g. no responses yet) makes no request at all.
 */
export function useFormInsights(formId: string, enabled: boolean) {
  const [state, setState] = useState<InsightsState>({ kind: "loading" });
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  // Bumping this loads the saved analysis again ("Try again")
  const [round, setRound] = useState(0);
  // Ignore a run that finishes after the page moved to another form
  const formIdRef = useRef(formId);
  useEffect(() => {
    formIdRef.current = formId;
  }, [formId]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    getFormAnalysis(formId)
      .then((result) => {
        if (!cancelled) setState(toState(result));
      })
      .catch(() => {
        if (!cancelled) setState({ kind: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [formId, enabled, round]);

  const reload = useCallback(() => {
    setState({ kind: "loading" });
    setRound((n) => n + 1);
  }, []);

  const run = useCallback(async () => {
    const id = formId;
    setIsRunning(true);
    setRunError(null);
    try {
      const result = await runFormAnalysis(id);
      if (formIdRef.current === id) setState(toState(result));
    } catch (err) {
      // The last saved analysis (if any) stays on screen under the error
      if (formIdRef.current === id) setRunError(runErrorMessage(err));
    } finally {
      if (formIdRef.current === id) setIsRunning(false);
    }
  }, [formId]);

  return { insights: state, isRunning, runError, run, reload };
}
