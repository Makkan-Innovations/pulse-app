"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Copy text to the clipboard. `status` drives the button label:
 * "copied" for 2 seconds after success, "failed" if the browser blocked it
 * (permissions, or a page not served over HTTPS).
 */
export function useCopy() {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Don't set state after the component has gone
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(text: string) {
    clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
      timer.current = setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("failed");
    }
  }

  return { copy, status };
}
