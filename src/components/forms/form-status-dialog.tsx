"use client";

import { useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError } from "@/lib/api-client";
import { clearFormDeadline, deadlineHasPassed, setFormStatus } from "@/lib/forms-api";
import type { Form } from "@/types/form";

const secondaryButton =
  "inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-60";
const primaryButton =
  "inline-flex h-10 items-center justify-center rounded-xl bg-[#050d63] px-4 text-sm font-semibold text-white hover:bg-[#0a1580] disabled:opacity-60";

export type FormStatusAction = "close" | "reopen";

function errorMessage(err: unknown, action: FormStatusAction): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return "Could not reach the server. Check your connection and try again.";
    if (err.status === 403) return `You don't have permission to ${action} forms.`;
    // 400 = the transition isn't allowed from the form's current status,
    // e.g. it was already closed/reopened in another tab
    if (err.status === 400) {
      return `This form can't be ${action === "close" ? "closed" : "reopened"} right now. Reload the page to see its latest status.`;
    }
  }
  return `Could not ${action} the form. Please try again.`;
}

// "2026-11-12" -> "12 November 2026"
function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * Confirms closing a published form, or reopening a closed one.
 * Open it by passing a form; close it by setting that back to null.
 *
 * Closing keeps every response — the share link just shows a "closed"
 * message. Reopening a form whose deadline has passed also removes the
 * deadline; otherwise it would be "published" but still closed to people.
 */
export function FormStatusDialog({
  form,
  action,
  onClose,
  onChanged,
}: {
  /** The form to change. null = dialog closed. */
  form: Form | null;
  action: FormStatusAction;
  onClose: () => void;
  /** Called with the updated form once the server confirms the change. */
  onChanged: (form: Form) => void;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(open: boolean) {
    // Don't let Esc / outside click close it halfway through a request
    if (!open && isSaving) return;
    if (!open) {
      setError(null);
      onClose();
    }
  }

  const removesDeadline = action === "reopen" && form !== null && deadlineHasPassed(form.settings);

  async function handleConfirm() {
    if (!form) return;
    setIsSaving(true);
    setError(null);
    try {
      // Deadline first: if this fails the form simply stays closed,
      // instead of being "published" but still blocked by the old deadline.
      if (removesDeadline) await clearFormDeadline(form);
      const updated = await setFormStatus(form.form_id, action === "close" ? "closed" : "published");
      onChanged(updated);
    } catch (err) {
      setError(errorMessage(err, action));
    } finally {
      setIsSaving(false);
    }
  }

  const title = form?.title.trim() || "Untitled form";
  const responses = form?.response_count;
  const keptResponses =
    responses === undefined || responses === 0
      ? "Any responses it has stay in Results"
      : `Its ${responses} ${responses === 1 ? "response stays" : "responses stay"} in Results`;

  return (
    <Dialog open={form !== null} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {action === "close" ? "Close" : "Reopen"} &ldquo;{title}&rdquo;?
          </DialogTitle>
          <DialogDescription>
            {action === "close" ? (
              <>
                People who open the link will see a &ldquo;closed&rdquo; message and can&rsquo;t send new
                answers. {keptResponses}, and you can reopen the form at any time.
              </>
            ) : (
              <>
                The same link will accept responses again.
                {removesDeadline && form?.settings.deadline && (
                  <>
                    {" "}
                    Its deadline ({formatDate(form.settings.deadline)}) has passed, so reopening also
                    removes the deadline — the form stays open until you close it.
                  </>
                )}
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <DialogFooter>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => handleOpenChange(false)}
            disabled={isSaving}
          >
            Cancel
          </button>
          <button type="button" className={primaryButton} onClick={handleConfirm} disabled={isSaving}>
            {isSaving
              ? action === "close"
                ? "Closing…"
                : "Reopening…"
              : action === "close"
                ? "Close form"
                : "Reopen form"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
