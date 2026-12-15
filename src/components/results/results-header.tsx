"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  LockOpen,
} from "lucide-react";

import { DeadlineDialog } from "@/components/forms/deadline-dialog";
import { FormStatusDialog } from "@/components/forms/form-status-dialog";
import { FormStatusBadge } from "@/components/forms/forms-status-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useShareLink } from "@/hooks/use-share-link";
import { ApiError } from "@/lib/api-client";
import { exportResponses, type ExportFormat } from "@/lib/forms-api";
import type { Form } from "@/types/form";

const secondaryButton =
  "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 sm:flex-none";

export function ResultsHeader({
  form,
  responseCount,
  onFormChange,
}: {
  form: Form;
  responseCount: number;
  /** Called with the updated form after it is closed or reopened. */
  onFormChange: (form: Form) => void;
}) {
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmingStatus, setConfirmingStatus] = useState(false);
  const [editingDeadline, setEditingDeadline] = useState(false);
  // Announced after a close/reopen ("Form closed." / "Form reopened.")
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [exported, setExported] = useState<string | null>(null);

  const isPublished = form.status === "published";
  const isClosed = form.status === "closed";
  const { status: linkStatus, copied, copy } = useShareLink(form, isPublished);

  const deadline = form.settings.deadline
    ? new Date(`${form.settings.deadline}T00:00:00`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      })
    : null;

  async function handleExport(format: ExportFormat) {
    const label = format === "csv" ? "CSV" : "Excel";
    setExporting(format);
    setMessage(null);
    setExported(null);
    try {
      await exportResponses(form.form_id, form.title, format);
      setExported(`${label} file with ${responseCount} ${responseCount === 1 ? "response" : "responses"} downloaded.`);
    } catch (err) {
      setMessage(exportErrorMessage(label, err));
    } finally {
      setExporting(null);
    }
  }

  async function handleCopy() {
    setMessage(null);
    setExported(null);
    const ok = await copy();
    if (!ok) setMessage("Could not copy the link. Open Share to copy it by hand.");
  }

  return (
    <header className="flex flex-col gap-4 border-b border-slate-200 bg-white px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
      <div className="min-w-0">
        <Link href="/forms" className="text-xs font-medium text-slate-500 hover:text-slate-900">
          ← All forms
        </Link>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">{form.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
          <FormStatusBadge status={form.status} />
          <span>
            {responseCount} {responseCount === 1 ? "response" : "responses"}
            {deadline && ` · ${form.status === "closed" ? "closed" : "closes"} ${deadline}`}
          </span>
          {(isPublished || isClosed) && (
            <button
              type="button"
              onClick={() => {
                setStatusNotice(null);
                setEditingDeadline(true);
              }}
              className="text-sm font-semibold text-[#050d63] hover:underline"
            >
              {form.settings.deadline ? "Change deadline" : "Add deadline"}
            </button>
          )}
        </div>
      </div>

      <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
        <div className="flex w-full items-center gap-3 sm:w-auto">
          {responseCount > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger
                disabled={exporting !== null}
                aria-busy={exporting !== null}
                className={secondaryButton}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                {exporting ? "Exporting…" : "Export"}
                <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuItem onClick={() => handleExport("csv")}>
                  <FileText aria-hidden="true" />
                  CSV (.csv)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExport("xlsx")}>
                  <FileSpreadsheet aria-hidden="true" />
                  Excel (.xlsx)
                </DropdownMenuItem>
                {/* What the file contains, so owners know before sharing it */}
                <p className="border-t border-slate-100 px-2 pt-2 pb-1 text-xs leading-relaxed text-slate-500">
                  One row per response, oldest first: submission time
                  {form.settings.anonymous ? "" : ", respondent name and email"}, then one column per
                  question. Files appear as name and link.
                  {form.settings.anonymous && " Anonymous form: no names or emails are included."}
                </p>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {(isPublished || isClosed) && (
            <button
              type="button"
              onClick={() => {
                setStatusNotice(null);
                setConfirmingStatus(true);
              }}
              className={secondaryButton}
            >
              {isClosed ? (
                <LockOpen className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Lock className="h-4 w-4" aria-hidden="true" />
              )}
              {isClosed ? "Reopen form" : "Close form"}
            </button>
          )}

          {isPublished && (
            <button
              type="button"
              onClick={handleCopy}
              disabled={linkStatus !== "ready"}
              title={linkStatus === "error" ? "Share link unavailable — reload to try again" : undefined}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white transition hover:bg-[#0a1580] disabled:opacity-60 sm:flex-none"
            >
              {copied ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
              {copied ? "Copied" : "Copy link"}
            </button>
          )}
        </div>

        {/* Announced to screen readers; also confirms the copy for them */}
        <p role="status" className={exported ? "text-xs font-medium text-green-700" : "sr-only"}>
          {exported ?? (copied ? "Share link copied to clipboard" : "")}
        </p>
        <p role="status" className="min-h-0 text-xs font-medium text-green-700 empty:hidden">
          {statusNotice}
        </p>
        {message && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {message}
          </p>
        )}
      </div>

      <DeadlineDialog
        form={editingDeadline ? { ...form, response_count: responseCount } : null}
        onClose={() => setEditingDeadline(false)}
        onChanged={(updated) => {
          setEditingDeadline(false);
          setStatusNotice(
            updated.settings.deadline
              ? `Deadline changed to ${new Date(`${updated.settings.deadline}T00:00:00`).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}.`
              : "Deadline removed. The form stays open until you close it.",
          );
          onFormChange(updated);
        }}
      />

      <FormStatusDialog
        form={confirmingStatus ? { ...form, response_count: responseCount } : null}
        action={isClosed ? "reopen" : "close"}
        onClose={() => setConfirmingStatus(false)}
        onChanged={(updated) => {
          setConfirmingStatus(false);
          setStatusNotice(
            updated.status === "closed"
              ? "Form closed. It no longer accepts responses."
              : "Form reopened. The link accepts responses again.",
          );
          onFormChange(updated);
        }}
      />
    </header>
  );
}

function exportErrorMessage(label: string, err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return `${label} export failed: could not reach the server. Check your connection and try again.`;
    if (err.status === 403) return "You do not have permission to export these responses.";
    if (err.status === 404) return `${label} export is not available for this form.`;
  }
  return `${label} export failed. Try again.`;
}
