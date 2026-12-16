"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CopyPlus, Loader2, Trash2, X } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { duplicateForm, getForms, isFormClosed, PartialSaveError, restoreForm } from "@/lib/forms-api";
import { listUsers } from "@/lib/admin-api";
import { FormOwnerCell, type OwnerLookup } from "@/components/forms/form-owner-cell";
import { DeleteFormDialog } from "@/components/forms/delete-form-dialog";
import { DeletedForms } from "@/components/forms/deleted-forms";
import { restoreErrorMessage } from "@/components/forms/restore-form-dialog";
import { EmptyFormsState } from "@/components/forms/empty-forms-state"; // NEW
import { RespondentForms } from "@/components/forms/respondent-forms";
import { useAuth } from "@/components/auth-provider";
import { FormsTableSkeleton } from "@/components/shared/loading-state";
import type { Form, FormStatus } from "@/types/form";

const statusStyles: Record<FormStatus, string> = {
  draft: "bg-slate-100 text-slate-600",
  published: "bg-green-50 text-green-700",
  closed: "bg-amber-50 text-amber-700",
};

function displayStatus(form: Form): FormStatus {
  return isFormClosed(form) ? "closed" : form.status;
}

/** Turns a failed duplicate into a message the user can act on. */
function duplicateErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return "Could not reach the server. Check your connection and try again.";
    if (err.status === 403) return "You don't have permission to create forms.";
    if (err.status === 404) return "That form no longer exists. Reload the page to see your latest forms.";
  }
  return "Could not duplicate the form. Please try again.";
}

/** The message above the table after a delete or a restore. */
type Notice = {
  tone: "success" | "error";
  text: string;
  /** After a delete: the form Undo brings back */
  undoFormId?: string;
  /** After a restore: where "Open it" goes */
  href?: string;
};

/** Where a restored form opens: drafts in the builder, closed forms at their results. */
function formHref(form: Form): string {
  if (displayStatus(form) === "closed") return `/forms/${form.form_id}/results`;
  return `/forms/${form.form_id}`;
}

function CreatorFormsPage() {
  const router = useRouter();
  const { user } = useAuth();
  // Admins see every form (GET /forms), so they get an Owner column
  const isAdmin = user?.role?.toLowerCase() === "admin";
  const [owners, setOwners] = useState<OwnerLookup>({ status: "loading" });
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | FormStatus>("all");

  // Stores the forms returned by the API
  const [forms, setForms] = useState<Form[]>([]);

  // Tracks loading and error states
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // The form whose "Delete" was clicked (null = dialog closed)
  const [formToDelete, setFormToDelete] = useState<Form | null>(null);
  // "Recently deleted" shows soft-deleted forms that can be restored
  const [view, setView] = useState<"forms" | "deleted">("forms");
  // "“X” was deleted." / "“X” was restored." shown above the table
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);
  // Bumped to load the forms list again
  const [reloadKey, setReloadKey] = useState(0);
  // After a delete the row (and its Delete button) is gone, so focus
  // can't return there. Send it to the notice instead.
  const noticeRef = useRef<HTMLDivElement>(null);
  // Where focus goes when the notice is closed (its ✕ button disappears)
  const headingRef = useRef<HTMLHeadingElement>(null);
  const justDeletedRef = useRef(false);

  // The form being copied right now (null = none). One at a time, so
  // every Duplicate button is disabled while a copy is being made.
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [duplicateError, setDuplicateError] = useState<{
    message: string;
    /** Set when a partial copy exists, so the user can open and check it */
    copyId?: string;
  } | null>(null);

  async function handleDuplicate(form: Form) {
    setNotice(null);
    setDuplicateError(null);
    setDuplicatingId(form.form_id);
    try {
      const copy = await duplicateForm(form.form_id);
      // A copy is a draft, and drafts open in the builder — the first
      // thing people do with a copy is rename and change it
      router.push(`/forms/${copy.form_id}`);
    } catch (err) {
      if (err instanceof PartialSaveError) {
        setDuplicateError({
          message: "The copy was created, but not every question was copied.",
          copyId: err.formId,
        });
      } else {
        setDuplicateError({ message: duplicateErrorMessage(err) });
      }
      setDuplicatingId(null);
    }
    // On success the button stays "busy" until the builder opens
  }

  function dismissNotice() {
    setNotice(null);
    headingRef.current?.focus();
  }

  function handleDeleted(formId: string) {
    const title = forms.find((f) => f.form_id === formId)?.title.trim() || "Untitled form";
    justDeletedRef.current = true;
    setForms((prev) => prev.filter((f) => f.form_id !== formId));
    setNotice({ tone: "success", text: `“${title}” was deleted.`, undoFormId: formId });
    setFormToDelete(null);
  }

  /** Puts a restored form back in the list, newest first like GET /forms. */
  function handleRestored(form: Form) {
    const title = form.title.trim() || "Untitled form";
    setForms((prev) =>
      [form, ...prev.filter((f) => f.form_id !== form.form_id)].sort((a, b) =>
        (b.created_at ?? "").localeCompare(a.created_at ?? ""),
      ),
    );
    setNotice({ tone: "success", text: `“${title}” was restored.`, href: formHref(form) });
  }

  /** Restore asked for a form that isn't deleted any more: refresh the list to show it. */
  function handleAlreadyRestored() {
    setNotice({ tone: "success", text: "This form was already restored." });
    setReloadKey((k) => k + 1);
  }

  async function handleUndo(formId: string) {
    setIsUndoing(true);
    try {
      handleRestored(await restoreForm(formId));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        handleAlreadyRestored();
      } else {
        setNotice({ tone: "error", text: restoreErrorMessage(err), undoFormId: formId });
      }
    } finally {
      setIsUndoing(false);
    }
  }

  function showView(next: "forms" | "deleted") {
    setNotice(null);
    setDuplicateError(null);
    setView(next);
  }

  // Fetch forms when the page loads
  useEffect(() => {
    async function loadForms() {
      try {
        setIsLoading(true);
        setError(null);

        const data = await getForms();
        setForms(data);
      } catch {
        setError("Could not load forms. Please try again.");
      } finally {
        setIsLoading(false);
      }
    }

    loadForms();
  }, [reloadKey]);

  // Admins only: load users once so each form's ownerId can show a name.
  // Kept apart from the forms request so a failure here never hides the forms.
  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    listUsers()
      .then((users) => {
        if (!cancelled) setOwners({ status: "ready", byId: new Map(users.map((u) => [u.id, u])) });
      })
      .catch(() => {
        if (!cancelled) setOwners({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  // Filter forms based on search and selected status
  const filteredForms = useMemo(() => {
    return forms.filter((form) => {
      const matchesSearch = form.title
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesStatus = statusFilter === "all" || displayStatus(form) === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [forms, search, statusFilter]);

  // Calculate the number of forms in each status
  const counts = {
    all: forms.length,
    draft: forms.filter((form) => displayStatus(form) === "draft").length,
    published: forms.filter((form) => displayStatus(form) === "published").length,
    closed: forms.filter((form) => displayStatus(form) === "closed").length,
  };

  // NEW: true when the API worked and there are no forms at all
  const hasNoForms = !isLoading && !error && forms.length === 0;

  return (
    <main className="w-full flex-1">
      {/* Page header */}
      <header className="flex flex-col gap-4 border-b border-slate-200 bg-white px-4 sm:px-8 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {view === "deleted" && (
            <button
              type="button"
              onClick={() => showView("forms")}
              className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              All forms
            </button>
          )}
          <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-slate-900 outline-none">
            {view === "deleted" ? "Recently deleted" : "Forms"}
          </h1>
          {view === "forms" && (
            <p className="mt-1 text-sm text-slate-500">
              Everything your team is collecting.
            </p>
          )}
        </div>

        {view === "forms" && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => showView("deleted")}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Recently deleted
            </button>
            <Link
              href="/forms/new"
              className="inline-flex h-11 items-center justify-center rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white transition hover:bg-[#0a1580]"
            >
              New form
            </Link>
          </div>
        )}
      </header>

      <div className="mx-auto w-full max-w-7xl p-4 sm:p-8">
        {/* role="status" makes screen readers announce it */}
        <div role="status">
          {notice && (
            <div
              ref={noticeRef}
              tabIndex={-1}
              className={`mb-4 flex items-center justify-between gap-3 rounded-xl border py-2 pr-2 pl-4 text-sm font-medium outline-none ${
                notice.tone === "error"
                  ? "border-red-200 bg-red-50 text-red-700"
                  : "border-green-200 bg-green-50 text-green-800"
              }`}
            >
              <p>
                {notice.text}
                {notice.href && (
                  <>
                    {" "}
                    <Link href={notice.href} className="font-semibold underline">
                      Open it
                    </Link>
                  </>
                )}
              </p>
              <div className="flex shrink-0 items-center gap-1">
                {notice.undoFormId && (
                  <button
                    type="button"
                    onClick={() => handleUndo(notice.undoFormId!)}
                    disabled={isUndoing}
                    className="inline-flex h-8 items-center rounded-lg px-3 font-semibold underline transition hover:bg-black/5 disabled:opacity-60"
                  >
                    {isUndoing ? "Restoring…" : notice.tone === "error" ? "Try again" : "Undo"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={dismissNotice}
                  aria-label="Dismiss message"
                  title="Dismiss"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg transition hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current/40"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>

        {duplicateError && (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 py-2 pr-2 pl-4 text-sm font-medium text-red-700"
          >
            <p>
              {duplicateError.message}{" "}
              {duplicateError.copyId && (
                <Link href={`/forms/${duplicateError.copyId}`} className="underline hover:text-red-800">
                  Open the copy to check it
                </Link>
              )}
            </p>
            <button
              type="button"
              onClick={() => setDuplicateError(null)}
              aria-label="Dismiss error"
              title="Dismiss"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-red-700 transition hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700/40"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {view === "deleted" ? (
          <DeletedForms onRestored={handleRestored} onAlreadyRestored={handleAlreadyRestored} />
        ) : /* empty state replaces the filters and table */ hasNoForms ? (
          <EmptyFormsState />
        ) : (
          <>
            {/* Filter pills + search */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-3">
                {(
                  [
                    ["all", "All"],
                    ["draft", "Draft"],
                    ["published", "Published"],
                    ["closed", "Closed"],
                  ] as const
                ).map(([status, label]) => {
                  const isActive = statusFilter === status;

                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFilter(status)}
                      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                        isActive
                          ? "border-[#050d63] bg-[#050d63] text-white"
                          : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                      }`}
                    >
                      {label}
                      <span
                        className={`inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-medium ${
                          isActive
                            ? "bg-white/20 text-white"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {counts[status]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div>
                <label htmlFor="form-search" className="sr-only">
                  Search forms
                </label>
                <input
                  id="form-search"
                  type="search"
                  placeholder="Search forms by title..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="h-10 w-full rounded-full border border-slate-200 bg-white px-4 text-sm outline-none placeholder:text-slate-400 focus:border-[#050d63] focus:ring-2 focus:ring-[#050d63]/20 sm:w-64"
                />
              </div>
            </div>

            {/* Table card */}
            <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {isLoading ? (
                <FormsTableSkeleton />
              ) : error ? (
                <div className="px-6 py-12 text-center text-sm text-red-600">
                  {error}
                </div>
              ) : filteredForms.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className={`w-full text-left text-sm ${isAdmin ? "min-w-[900px]" : "min-w-[720px]"}`}>
                    <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-6 py-4 font-semibold">Form</th>
                        {isAdmin && <th className="px-4 py-4 font-semibold">Owner</th>}
                        <th className="px-4 py-4 font-semibold">Status</th>
                        <th className="px-4 py-4 font-semibold">Responses</th>
                        <th className="px-4 py-4 font-semibold">Created</th>
                        <th className="px-6 py-4 text-right font-semibold">
                          <span className="sr-only">Action</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredForms.map((form) => (
                        <tr key={form.form_id} className="hover:bg-slate-50">
                          <td className="px-6 py-5">
                            <p className="font-semibold text-slate-900">
                              {form.title}
                            </p>
                            <p className="mt-0.5 text-xs capitalize text-slate-500">
                              {form.type.replace("_", " ")}
                            </p>
                          </td>
                          {isAdmin && (
                            <td className="max-w-[220px] px-4 py-5">
                              <FormOwnerCell ownerId={form.owner_id} owners={owners} currentUserId={user?.id} />
                            </td>
                          )}
                          <td className="px-4 py-5">
                            <span
                              className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusStyles[displayStatus(form)]}`}
                            >
                              {displayStatus(form)}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-5 text-slate-600">
                            {form.response_count === undefined
                              ? "—"
                              : `${form.response_count} ${form.response_count === 1 ? "response" : "responses"}`}
                          </td>
                          <td className="whitespace-nowrap px-4 py-5 text-slate-500">
                            {form.created_at
                              ? new Date(form.created_at).toLocaleDateString("en-GB", {
                                  day: "numeric",
                                  month: "short",
                                  year: "numeric",
                                })
                              : "—"}
                          </td>
                          <td className="whitespace-nowrap px-6 py-5 text-right">
                            {displayStatus(form) !== "draft" && (
                              <Link
                                href={`/forms/${form.form_id}/results`}
                                className="mr-4 font-medium text-[#050d63] hover:underline"
                              >
                                Results
                              </Link>
                            )}
                            {displayStatus(form) !== "closed" && (
                              <Link
                                href={`/forms/${form.form_id}`}
                                className="font-medium text-slate-800 hover:underline"
                              >
                                {displayStatus(form) === "draft" ? "Continue" : "Share"}
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDuplicate(form)}
                              disabled={duplicatingId !== null}
                              aria-busy={duplicatingId === form.form_id}
                              aria-label={`Duplicate ${form.title.trim() || "Untitled form"}`}
                              title={duplicatingId === form.form_id ? "Duplicating…" : "Duplicate form"}
                              className="ml-3 inline-flex h-8 w-8 items-center justify-center rounded-lg align-middle text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#050d63]/30 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {duplicatingId === form.form_id ? (
                                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                              ) : (
                                <CopyPlus className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNotice(null);
                                setFormToDelete(form);
                              }}
                              aria-label={`Delete ${form.title.trim() || "Untitled form"}`}
                              title="Delete form"
                              className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg align-middle text-red-600 transition hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600/40"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                // CHANGED: only reached when forms exist but none match the
                // search or filter, so the "Create a form" button is gone
                <div className="px-6 py-12 text-center">
                  <h2 className="font-semibold text-slate-900">
                    No forms found
                  </h2>
                  <p className="mt-2 text-sm text-slate-500">
                    Try changing your search or status filter.
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <DeleteFormDialog
        form={formToDelete}
        onClose={() => setFormToDelete(null)}
        onDeleted={handleDeleted}
        finalFocus={() => {
          // Deleted: focus the notice. Cancelled: default (back to the button).
          if (!justDeletedRef.current) return true;
          justDeletedRef.current = false;
          return noticeRef.current ?? true;
        }}
      />
    </main>
  );
}

export default function FormsPage() {
  const { user } = useAuth();
  return user?.role?.toLowerCase() === "respondent" ? <RespondentForms /> : <CreatorFormsPage />;
}
