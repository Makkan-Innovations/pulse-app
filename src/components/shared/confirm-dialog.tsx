"use client";

import type { ReactNode } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const secondaryButton =
  "inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-60";
const confirmButtons = {
  danger:
    "inline-flex h-10 items-center justify-center rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60",
  primary:
    "inline-flex h-10 items-center justify-center rounded-xl bg-[#050d63] px-4 text-sm font-semibold text-white hover:bg-[#0a1580] disabled:opacity-60",
} as const;

/**
 * Pulse's own "are you sure?" dialog. Use it instead of window.confirm(),
 * which shows the browser's grey box with the site address ("… says").
 *
 * Controlled: render it with `open`, and close it in onCancel/onConfirm.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "danger",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** danger = red button, for deleting or revoking. */
  tone?: keyof typeof confirmButtons;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <button type="button" className={secondaryButton} onClick={onCancel}>
            {cancelLabel}
          </button>
          <button type="button" className={confirmButtons[tone]} onClick={onConfirm}>
            {confirmLabel}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
