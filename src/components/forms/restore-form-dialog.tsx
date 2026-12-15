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
import { restoreForm } from "@/lib/forms-api";
import type { Form } from "@/types/form";

const secondaryButton =
  "inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50";
const primaryButton =
  "inline-flex h-10 items-center justify-center rounded-xl bg-[#050d63] px-4 text-sm font-semibold text-white hover:bg-[#0a1580] disabled:opacity-60";

/** Turns a failed restore into a message the user can act on. */
export function restoreErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return "Could not reach the server. Check your connection and try again.";
    if (err.status === 403) return "You don't have permission to restore forms.";
  }
  return "Could not restore the form. Please try again.";
}

/** What coming back means for a form, by the status it keeps. */
function restoreNote(form: Pick<Form, "status" | "response_count">): string {
  const responses = form.response_count ?? 0;
  const kept =
    responses > 0 ? ` Its ${responses} ${responses === 1 ? "response comes" : "responses come"} back too.` : "";
  if (form.status === "published") {
    return `It's published, so people with the link can respond again straight away.${kept}`;
  }
  if (form.status === "closed") {
    return `It stays closed, so nobody can respond until you reopen it.${kept}`;
  }
  return "It comes back as a draft, with its questions as you left them.";
}

/**
 * Asks "restore this?" and restores a soft-deleted form.
 * Open it by passing a form; close it by setting that back to null.
 */
export function RestoreFormDialog({
  form,
  onClose,
  onRestored,
  onGone,
}: {
  /** The deleted form to restore. null = dialog closed. */
  form: Form | null;
  onClose: () => void;
  /** Called with the restored form once the server confirms. */
  onRestored: (form: Form) => void;
  /** 404: nothing to restore (already restored, or not available to this user). */
  onGone: (formId: string) => void;
}) {
  const [isRestoring, setIsRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(open: boolean) {
    if (!open && isRestoring) return;
    if (!open) {
      setError(null);
      onClose();
    }
  }

  async function handleRestore() {
    if (!form) return;
    setIsRestoring(true);
    setError(null);
    try {
      onRestored(await restoreForm(form.form_id));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        onGone(form.form_id);
      } else {
        setError(restoreErrorMessage(err));
      }
    } finally {
      setIsRestoring(false);
    }
  }

  const title = form?.title.trim() || "Untitled form";

  return (
    <Dialog open={form !== null} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Restore &ldquo;{title}&rdquo;?</DialogTitle>
          <DialogDescription>{form ? restoreNote(form) : ""}</DialogDescription>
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
            disabled={isRestoring}
          >
            Cancel
          </button>
          <button type="button" className={primaryButton} onClick={handleRestore} disabled={isRestoring}>
            {isRestoring ? "Restoring…" : "Restore form"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
