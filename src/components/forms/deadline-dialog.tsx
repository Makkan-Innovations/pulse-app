"use client";

import { useState } from "react";

import { todayLocal } from "@/components/builder/question-settings";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError } from "@/lib/api-client";
import { deadlineHasPassed, setFormDeadline } from "@/lib/forms-api";
import type { Form } from "@/types/form";

const secondaryButton =
  "inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-60";
const primaryButton =
  "inline-flex h-10 items-center justify-center rounded-xl bg-[#050d63] px-4 text-sm font-semibold text-white hover:bg-[#0a1580] disabled:opacity-60";

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return "Could not reach the server. Check your connection and try again.";
    if (err.status === 403) return "You don't have permission to change this form's deadline.";
    if (err.status === 404) return "This form no longer exists. Reload the page.";
    if (err.status === 400) return err.message;
  }
  return "Could not change the deadline. Please try again.";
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
 * Lets an admin or the form's creator extend, shorten or remove a
 * published or closed form's deadline, even after responses have come in.
 * Open it by passing a form; close it by setting that back to null.
 */
export function DeadlineDialog({
  form,
  onClose,
  onChanged,
}: {
  /** The form to change. null = dialog closed. */
  form: Form | null;
  onClose: () => void;
  /** Called with the updated form once the server confirms the change. */
  onChanged: (form: Form) => void;
}) {
  return (
    <Dialog
      open={form !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-md">
        {/* Keyed by form so the date resets each time it opens */}
        {form && <DeadlineForm key={form.form_id} form={form} onClose={onClose} onChanged={onChanged} />}
      </DialogContent>
    </Dialog>
  );
}

function DeadlineForm({
  form,
  onClose,
  onChanged,
}: {
  form: Form;
  onClose: () => void;
  onChanged: (form: Form) => void;
}) {
  const today = todayLocal();
  const current = form.settings.deadline;
  const passed = deadlineHasPassed(form.settings);
  // Start from the current deadline if it is still ahead, else blank
  const [date, setDate] = useState(current && !passed ? current : "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isClosed = form.status === "closed";
  const invalid = date !== "" && date < today;

  async function save(deadline: string | null) {
    setIsSaving(true);
    setError(null);
    try {
      onChanged(await setFormDeadline(form, deadline));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (date && !invalid) save(date);
      }}
      className="flex flex-col gap-4"
    >
      <DialogHeader>
        <DialogTitle>Change deadline</DialogTitle>
        <DialogDescription>
          {current
            ? passed
              ? `The deadline passed on ${formatDate(current)}. Pick a new date to accept responses again.`
              : `Currently closes on ${formatDate(current)}.`
            : "This form has no deadline: it stays open until you close it."}
        </DialogDescription>
      </DialogHeader>

      <div>
        <label htmlFor="deadline-date" className="text-sm font-medium text-slate-800">
          New deadline
        </label>
        <input
          id="deadline-date"
          type="date"
          min={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby="deadline-note"
          className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#050d63] aria-invalid:border-red-400"
        />
        <p id="deadline-note" className={`mt-1.5 text-xs ${invalid ? "text-red-600" : "text-slate-500"}`}>
          {invalid
            ? "Choose today or a later date."
            : "Responses are accepted until 11:59 pm (your time) on that day. Existing responses are kept."}
        </p>
      </div>

      {isClosed && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          This form is closed. Changing the deadline doesn&rsquo;t reopen it: use <b>Reopen</b> for that.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <DialogFooter className="gap-2 sm:justify-between">
        {current ? (
          <button
            type="button"
            className="text-sm font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-60"
            onClick={() => save(null)}
            disabled={isSaving}
          >
            Remove deadline
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <button type="button" className={secondaryButton} onClick={onClose} disabled={isSaving}>
            Cancel
          </button>
          <button type="submit" className={primaryButton} disabled={isSaving || !date || invalid}>
            {isSaving ? "Saving…" : "Save deadline"}
          </button>
        </div>
      </DialogFooter>
    </form>
  );
}
