"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Copy, Lock, Mail } from "lucide-react";

import { DeadlineDialog } from "@/components/forms/deadline-dialog";
import { FormStatusDialog } from "@/components/forms/form-status-dialog";
import { Badge } from "@/components/ui/badge";
import { useShareLink } from "@/hooks/use-share-link";
import { sendFormInvitations } from "@/lib/invitations-api";
import type { Form } from "@/types/form";

// "2026-10-20" -> "20 October 2026"
function formatDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

const infoCard =
  "flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const infoLabel =
  "text-[11px] font-semibold uppercase tracking-wider text-slate-500";

export function FormLiveView({ form }: { form: Form }) {
  const router = useRouter();
  const { shareLink, status, copied, copy } = useShareLink(form);
  // Open while the "Close form?" confirmation is showing
  const [confirmingClose, setConfirmingClose] = useState(false);
  // The deadline can change here (Change deadline), so keep the latest
  const [deadline, setDeadline] = useState(form.settings.deadline);
  const [editingDeadline, setEditingDeadline] = useState(false);
  const [deadlineNotice, setDeadlineNotice] = useState<string | null>(null);
  const displayLink =
    status === "ready"
      ? shareLink.replace(/^https?:\/\//, "")
      : status === "error"
        ? "Share link unavailable — reload to try again"
        : "Getting the share link…";

  // copy() resolves false when the browser blocks the clipboard
  // (e.g. a non-HTTPS staging URL) — tell the user instead of doing nothing
  const [copyFailed, setCopyFailed] = useState(false);
  const [sendingInvitations, setSendingInvitations] = useState(false);
  const [invitationNotice, setInvitationNotice] = useState<string | null>(null);
  const [invitationError, setInvitationError] = useState<string | null>(null);

  async function handleCopy() {
    setCopyFailed(!(await copy()));
  }

  async function handleSendInvitations() {
    setSendingInvitations(true);
    setInvitationNotice(null);
    setInvitationError(null);
    try {
      const result = await sendFormInvitations(form.form_id);
      setInvitationNotice(`${result.sentCount} invitation${result.sentCount === 1 ? "" : "s"} sent.`);
    } catch (error) {
      setInvitationError(error instanceof Error ? error.message : "Could not send invitations.");
    } finally {
      setSendingInvitations(false);
    }
  }

  const { anonymous } = form.settings;

  return (
    <main className="w-full flex-1">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-slate-200 bg-white px-4 sm:px-8 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">
            {form.title}
          </h1>
          <div className="mt-2 flex items-center gap-3 text-sm text-slate-500">
            <Badge className="h-6 rounded-full bg-green-50 px-3 text-xs font-semibold text-green-700 hover:bg-green-50">
              Published
            </Badge>
            <span>Accepting responses</span>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <button
            type="button"
            onClick={() => setConfirmingClose(true)}
            // Phones: its own full-width row under the other two buttons
            className="order-last inline-flex h-11 basis-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50 sm:order-none sm:basis-auto"
          >
            <Lock className="h-4 w-4" aria-hidden="true" />
            Close form
          </button>
          <Link
            href="/forms"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50 sm:flex-none"
          >
            All forms
          </Link>
          <Link
            href={`/forms/${form.form_id}/results`}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white transition hover:bg-[#0a1580] sm:flex-none"
          >
            View results
          </Link>
        </div>
      </header>

      <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-8">
        {/* Hero card */}
        <div className="flex flex-col items-center rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-green-100 text-green-600">
            <Check className="h-8 w-8" strokeWidth={2.5} />
          </div>

          <h2 className="mt-6 text-2xl font-semibold text-slate-900">
            Your form is live
          </h2>
          <p className="mt-3 text-sm text-slate-500">
            Share this link. Only published forms accept responses.
          </p>

          <div className="mt-6 flex w-full max-w-xl flex-wrap items-center justify-center gap-3">
            <div className="flex h-11 min-w-0 flex-1 items-center rounded-xl bg-slate-100 px-4 text-sm text-slate-700 sm:min-w-[320px]">
              <span className="truncate">{displayLink}</span>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              disabled={!shareLink}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
            >
              {copied ? (
                <Check className="h-4 w-4" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copied ? "Copied" : "Copy link"}
            </button>

            {shareLink && (
              <a
                href={shareLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-11 items-center rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white transition hover:bg-[#0a1580]"
              >
                Open the form
              </a>
            )}
          </div>

          <p role="status" className="mt-3 min-h-5 text-sm text-red-600">
            {copyFailed &&
              "Could not copy automatically — select the link above and copy it."}
          </p>
        </div>

        <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-900">Email invitations</h2>
            <p className="mt-1 text-sm text-slate-500">
              {form.settings.invitation_recipient_mode === "selected"
                ? `${form.settings.invitation_recipient_ids?.length ?? 0} selected respondent${form.settings.invitation_recipient_ids?.length === 1 ? "" : "s"}.`
                : "All active respondent accounts will be invited."}
            </p>
            <p role="status" className="mt-2 min-h-5 text-sm text-green-700">
              {invitationNotice}
            </p>
            {invitationError && <p role="alert" className="text-sm text-red-600">{invitationError}</p>}
          </div>
          <button
            type="button"
            onClick={handleSendInvitations}
            disabled={sendingInvitations}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#050d63] px-4 text-sm font-semibold text-white transition hover:bg-[#0a1580] disabled:cursor-wait disabled:opacity-60"
          >
            <Mail className="h-4 w-4" />
            {sendingInvitations ? "Sending…" : "Send invitations"}
          </button>
        </section>

        {/* Info cards */}
        <div className="grid gap-4 md:grid-cols-3">
          <div className={infoCard}>
            <p className={infoLabel}>Who can answer</p>
            {/* The API requires a signed-in respondent unless
                allowAnonymous is on */}
            <p className="mt-2 text-lg font-semibold text-slate-900">
              {anonymous ? "Anyone with the link" : "Signed-in people with the link"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {anonymous
                ? "No account needed — nothing identifies them"
                : "They sign in, so each answer is linked to a person"}
            </p>
          </div>

          <div className={infoCard}>
            <div className="flex items-center justify-between gap-2">
              <p className={infoLabel}>Closes on</p>
              <button
                type="button"
                onClick={() => {
                  setDeadlineNotice(null);
                  setEditingDeadline(true);
                }}
                className="text-xs font-semibold text-[#050d63] hover:underline"
              >
                Change<span className="sr-only"> deadline</span>
              </button>
            </div>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              {deadline ? formatDate(deadline) : "No deadline"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {deadline
                ? "Responses stop automatically — or close it sooner above"
                : "Stays open until you close it (button above)"}
            </p>
            <p role="status" className="mt-1 text-xs font-medium text-green-700">
              {deadlineNotice ?? ""}
            </p>
          </div>

          <div className={infoCard}>
            <p className={infoLabel}>Status</p>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              Published
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Only published forms accept responses
            </p>
            {/* TODO: link to the locked builder ("Edit what is still
                editable") once that screen exists — /edit is not a route */}
          </div>
        </div>
      </div>

      <DeadlineDialog
        form={editingDeadline ? { ...form, settings: { ...form.settings, deadline } } : null}
        onClose={() => setEditingDeadline(false)}
        onChanged={(updated) => {
          setDeadline(updated.settings.deadline);
          setEditingDeadline(false);
          setDeadlineNotice(
            updated.settings.deadline
              ? `Deadline changed to ${formatDate(updated.settings.deadline)}.`
              : "Deadline removed. The form stays open until you close it.",
          );
        }}
      />

      <FormStatusDialog
        form={confirmingClose ? form : null}
        action="close"
        onClose={() => setConfirmingClose(false)}
        // A closed form only has results left — the same place
        // /forms/{id} sends closed forms when it loads
        onChanged={(closed) => router.replace(`/forms/${closed.form_id}/results`)}
      />
    </main>
  );
}
