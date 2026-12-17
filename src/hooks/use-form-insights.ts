"use client";

import { useCallback, useEffect, useState } from "react";

import { getFormInsights } from "@/lib/insights-api";
import type { InsightsState } from "@/types/insights";

/** How often to ask again while the server is still analysing. */
const POLL_INTERVAL_MS = 5_000;
/** Stop asking after this long and let the person decide to keep waiting. */
const MAX_WAIT_MS = 90_000;

/**
 * Loads the AI analysis for a form, on its own, so the rest of the
 * results page never waits for it. While the server says "pending" it
 * checks again every few seconds; after MAX_WAIT_MS it stops ("slow").
 * `retry` starts over (used by the panel's "Check again" button).
 *
 * `enabled: false` (e.g. no responses yet) makes no request at all.
 */
export function useFormInsights(formId: string, enabled: boolean) {
  const [state, setState] = useState<InsightsState>({ kind: "loading" });
  // Bumping this re-runs the effect below = a fresh round of checks
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false; // set on unmount/restart: ignore late answers
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();

    async function check() {
      try {
        const snapshot = await getFormInsights(formId);
        if (cancelled) return;

        if (snapshot.kind === "pending") {
          if (Date.now() - startedAt >= MAX_WAIT_MS) {
            setState({ kind: "slow" });
            return;
          }
          timer = setTimeout(check, POLL_INTERVAL_MS);
        }
        setState(snapshot);
      } catch {
        if (!cancelled) setState({ kind: "error" });
      }
    }

    check();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [formId, enabled, round]);

  const retry = useCallback(() => {
    setState({ kind: "loading" });
    setRound((n) => n + 1);
  }, []);

  return { insights: state, retry };
}
