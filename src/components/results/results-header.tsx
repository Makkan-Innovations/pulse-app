"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Copy, Download, FileSpreadsheet, FileText } from "lucide-react";

import { FormStatusBadge } from "@/components/forms/forms-status-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useShareLink } from "@/hooks/use-share-link";
import { exportResponses, type ExportFormat } from "@/lib/forms-api";
import type { Form } from "@/types/form";

const secondaryButton =
  "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 sm:flex-none";

export function ResultsHeader({ form, responseCount }: { form: Form; responseCount: number }) {
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const isPublished = form.status === "published";
  const { status: linkStatus, copied, copy } = useShareLink(form, isPublished);

  const deadline = form.settings.deadline
    ? new Date(`${form.settings.deadline}T00:00:00`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      })
    : null;

  async function handleExport(format: ExportFormat) {
    setExporting(format);
    setMessage(null);
    try {
      await exportResponses(form.form_id, form.title, format);
    } catch {
      setMessage(`${format === "csv" ? "CSV" : "Excel"} export failed. Try again.`);
    } finally {
      setExporting(null);
    }
  }

  async function handleCopy() {
    setMessage(null);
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
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => handleExport("csv")}>
                  <FileText aria-hidden="true" />
                  CSV (.csv)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExport("xlsx")}>
                  <FileSpreadsheet aria-hidden="true" />
                  Excel (.xlsx)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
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
        <p role="status" className="sr-only">
          {copied ? "Share link copied to clipboard" : ""}
        </p>
        {message && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {message}
          </p>
        )}
      </div>
    </header>
  );
}
