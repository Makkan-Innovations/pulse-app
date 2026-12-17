"use client";

import { useState, type ComponentProps } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError } from "@/lib/api-client";
import { deleteForm } from "@/lib/forms-api";
import type { Form } from "@/types/form";

const secondaryButton =
  "inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50";
const dangerButton =
  "inline-flex h-10 items-center justify-center rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60";

/** Turns a failed DELETE /forms/{id} into a message the user can act on. */
function deleteErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return "Could not reach the server. Check your connection and try again.";
    if (err.status === 403) return "You don't have permission to delete forms.";
  }
  return "Could not delete the form. Please try again.";
}

/**
 * Asks "are you sure?" and deletes the form. Used by the forms list and the
 * builder, so both behave the same.
 *
 * Open it by passing a form; close it by setting that back to null.
 * The backend soft-deletes (DELETE /forms/{id} sets deletedAt), so the
 * form and its responses can be restored from "Recently deleted".
 */
export function DeleteFormDialog({
  form,
  onClose,
  onDeleted,
  finalFocus,
}: {
  /** The form to delete. null = dialog closed. */
  form: Pick<Form, "form_id" | "title" | "status" | "response_count"> | null;
  onClose: () => void;
  /** Called after the server confirms the delete (or says it's already gone). */
  onDeleted: (formId: string) => void;
  /** Where focus goes when the dialog closes (see Base UI Dialog.Popup). */
  finalFocus?: ComponentProps<typeof DialogContent>["finalFocus"];
}) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(open: boolean) {
    // Don't let Esc / outside click close it halfway through a delete
    if (!open && isDeleting) return;
    if (!open) {
      setError(null);
      onClose();
    }
  }

  async function handleDelete() {
    if (!form) return;
    setIsDeleting(true);
    setError(null);
    try {
      const ok = await deleteForm(form.form_id);
      // Mock API returns false when the id isn't there: already gone
      if (!ok) throw new ApiError("Form not found", 404);
      onDeleted(form.form_id);
    } catch (err) {
      // 404 = already deleted (e.g. in another tab). The user wanted it
      // gone, and it is, so treat it as a success.
      if (err instanceof ApiError && err.status === 404) {
        onDeleted(form.form_id);
      } else {
        setError(deleteErrorMessage(err));
      }
    } finally {
      setIsDeleting(false);
    }
  }

  const title = form?.title.trim() || "Untitled form";
  const responses = form?.response_count ?? 0;

  return (
    <Dialog open={form !== null} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>Delete &ldquo;{title}&rdquo;?</DialogTitle>
          <DialogDescription>
            It will be removed from your forms
            {responses > 0 && `, along with its ${responses} ${responses === 1 ? "response" : "responses"}`}
            {form?.status === "published" && ", and its link will stop accepting responses"}
            . You can restore it from Recently deleted.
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
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button type="button" className={dangerButton} onClick={handleDelete} disabled={isDeleting}>
            {isDeleting ? "Deleting…" : "Delete form"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
