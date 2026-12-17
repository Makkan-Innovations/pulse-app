"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BarChart3, ChevronRight, Clock, Inbox, MessageSquareText, Radio } from "lucide-react";

import { useAuth } from "@/components/auth-provider";
import type { OwnerLookup } from "@/components/forms/form-owner-cell";
import { FormStatusBadge } from "@/components/forms/forms-status-badge";
import { FormsTableSkeleton } from "@/components/shared/loading-state";
import { listUsers } from "@/lib/admin-api";
import { getForms, isFormClosed } from "@/lib/forms-api";
import type { Form } from "@/types/form";

type Filter = "all" | "open" | "closed";
type Sort = "recent" | "responses" | "deadline";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local midnight today, so "closes in N days" counts calendar days. */
function startOfToday(): number {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

/** Whole days from today until a "YYYY-MM-DD" deadline (0 = today, negative = passed). */
function daysUntil(deadline: string): number {
  return Math.round((new Date(`${deadline}T00:00:00`).getTime() - startOfToday()) / DAY_MS);
}

function shortDate(deadline: string): string {
  return new Date(`${deadline}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** "Closes in 3 days", "Closes today", "Closed 8 Dec", "No deadline". */
function deadlineText(form: Form): { text: string; soon: boolean } {
  const { deadline } = form.settings;
  if (form.status === "closed") {
    return { text: deadline && daysUntil(deadline) < 0 ? `Closed (deadline was ${shortDate(deadline)})` : "Closed", soon: false };
  }
  if (!deadline) return { text: "No deadline", soon: false };
  const days = daysUntil(deadline);
  if (days < 0) return { text: `Closed ${shortDate(deadline)}`, soon: false };
  if (days === 0) return { text: "Closes today", soon: true };
  if (days === 1) return { text: "Closes tomorrow", soon: true };
  if (days <= 7) return { text: `Closes in ${days} days`, soon: true };
  return { text: `Closes ${shortDate(deadline)}`, soon: false };
}

function StatTile({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof Inbox;
  label: string;
  value: number;
  note: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
        <Icon className="h-4 w-4" aria-hidden="true" />
        {label}
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-900">{value}</p>
      <p className="mt-0.5 text-xs text-slate-500">{note}</p>
    </div>
  );
}

/**
 * Sidebar "Results": how every form that can have responses (published
 * or closed) is doing, with a way into each one's results. Drafts are
 * left out: they can't have responses yet.
 */
export default function ResultsIndexPage() {
  const { user } = useAuth();
  const isAdmin = user?.role?.toLowerCase() === "admin";

  const [forms, setForms] = useState<Form[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [owners, setOwners] = useState<OwnerLookup>({ status: "loading" });

  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("recent");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    getForms()
      .then((all) => {
        if (!cancelled) setForms(all.filter((f) => f.status !== "draft"));
      })
      .catch(() => {
        if (!cancelled) setError("Could not load your forms. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Admins see everyone's forms, so show whose each one is. Kept apart
  // from the forms request so a failure here never hides the list.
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

  const stats = useMemo(() => {
    const open = forms.filter((f) => !isFormClosed(f));
    return {
      responses: forms.reduce((sum, f) => sum + (f.response_count ?? 0), 0),
      withResponses: forms.filter((f) => (f.response_count ?? 0) > 0).length,
      open: open.length,
      openEmpty: open.filter((f) => f.response_count === 0).length,
      closingSoon: open.filter((f) => f.settings.deadline && daysUntil(f.settings.deadline) <= 7).length,
      closed: forms.length - open.length,
    };
  }, [forms]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = forms.filter((f) => {
      if (filter === "open" && isFormClosed(f)) return false;
      if (filter === "closed" && !isFormClosed(f)) return false;
      return !query || f.title.toLowerCase().includes(query);
    });
    if (sort === "responses") {
      return [...list].sort((a, b) => (b.response_count ?? 0) - (a.response_count ?? 0));
    }
    if (sort === "deadline") {
      // Open forms with a deadline first, soonest first; then everything else
      const key = (f: Form) =>
        !isFormClosed(f) && f.settings.deadline ? daysUntil(f.settings.deadline) : Number.POSITIVE_INFINITY;
      return [...list].sort((a, b) => key(a) - key(b));
    }
    return list; // GET /forms is newest first already
  }, [forms, filter, sort, search]);

  function ownerName(form: Form): string | null {
    if (!isAdmin || !form.owner_id) return null;
    if (form.owner_id === user?.id) return "You";
    if (owners.status !== "ready") return null;
    return owners.byId.get(form.owner_id)?.name ?? null;
  }

  const filters: [Filter, string, number][] = [
    ["all", "All", forms.length],
    ["open", "Collecting", stats.open],
    ["closed", "Closed", stats.closed],
  ];

  return (
    <main className="w-full flex-1">
      <header className="border-b border-slate-200 bg-white px-4 py-5 sm:px-8">
        <h1 className="text-2xl font-semibold text-slate-900">Results</h1>
        <p className="mt-1 text-sm text-slate-500">
          How your forms are doing. Open one to read its responses, see the AI summary and export.
        </p>
      </header>

      <div className="mx-auto w-full max-w-7xl p-4 sm:p-8">
        {isLoading && <FormsTableSkeleton />}

        {error && (
          <p role="alert" className="text-sm font-medium text-red-600">
            {error}
          </p>
        )}

        {!isLoading && !error && forms.length === 0 && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <BarChart3 className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="text-lg font-semibold text-slate-900">No results yet</h2>
            <p className="max-w-sm text-sm text-slate-500">
              Results appear here once a form is published and people start answering it.
            </p>
            <Link
              href="/forms"
              className="mt-2 inline-flex h-11 items-center rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white hover:bg-[#0a1580]"
            >
              Go to forms
            </Link>
          </div>
        )}

        {!isLoading && !error && forms.length > 0 && (
          <>
            {/* Overview */}
            <section aria-label="Overview" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              <StatTile
                icon={MessageSquareText}
                label="Responses"
                value={stats.responses}
                note={`across ${stats.withResponses} ${stats.withResponses === 1 ? "form" : "forms"}`}
              />
              <StatTile
                icon={Radio}
                label="Collecting now"
                value={stats.open}
                note={`${stats.open === 1 ? "form is" : "forms are"} open for answers`}
              />
              <StatTile
                icon={Inbox}
                label="No responses yet"
                value={stats.openEmpty}
                note="open forms waiting for answers"
              />
              <StatTile
                icon={Clock}
                label="Closing soon"
                value={stats.closingSoon}
                note="deadline in the next 7 days"
              />
            </section>

            {/* Filters, sort, search */}
            <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-2">
                {filters.map(([value, label, count]) => {
                  const active = filter === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setFilter(value)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                        active
                          ? "border-[#050d63] bg-[#050d63] text-white"
                          : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                      }`}
                    >
                      {label}
                      <span
                        className={`inline-flex min-w-6 justify-center rounded-full px-1.5 py-0.5 text-xs font-medium ${
                          active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  Sort by
                  <select
                    value={sort}
                    onChange={(e) => setSort(e.target.value as Sort)}
                    className="h-10 rounded-full border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#050d63] focus:ring-2 focus:ring-[#050d63]/20"
                  >
                    <option value="recent">Newest</option>
                    <option value="responses">Most responses</option>
                    <option value="deadline">Closing soonest</option>
                  </select>
                </label>
                <label htmlFor="results-search" className="sr-only">
                  Search forms
                </label>
                <input
                  id="results-search"
                  type="search"
                  placeholder="Search forms by title..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-10 w-full rounded-full border border-slate-200 bg-white px-4 text-sm outline-none placeholder:text-slate-400 focus:border-[#050d63] focus:ring-2 focus:ring-[#050d63]/20 sm:w-64"
                />
              </div>
            </div>

            {/* Forms */}
            {visible.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center">
                <h2 className="font-semibold text-slate-900">No forms found</h2>
                <p className="mt-2 text-sm text-slate-500">Try changing your search or filter.</p>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {visible.map((form) => {
                  const responses = form.response_count;
                  const questions = form.question_count ?? form.questions.length;
                  const deadline = deadlineText(form);
                  const owner = ownerName(form);
                  return (
                    <li key={form.form_id}>
                      <Link
                        href={`/forms/${form.form_id}/results`}
                        className="flex items-center gap-4 px-5 py-4 transition hover:bg-slate-50 focus-visible:bg-slate-50"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-slate-900">{form.title}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                            <FormStatusBadge status={isFormClosed(form) ? "closed" : form.status} />
                            <span className="capitalize">{form.type.replace("_", " ")}</span>
                            <span>
                              {questions} {questions === 1 ? "question" : "questions"}
                            </span>
                            <span className={deadline.soon ? "font-medium text-amber-700" : undefined}>
                              {deadline.text}
                            </span>
                            {owner && <span>by {owner}</span>}
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          {responses === undefined ? (
                            <span className="text-sm text-slate-400">—</span>
                          ) : responses === 0 ? (
                            <span className="text-sm text-slate-500">No responses yet</span>
                          ) : (
                            <>
                              <p className="text-lg font-semibold tabular-nums text-slate-900">{responses}</p>
                              <p className="text-xs text-slate-500">{responses === 1 ? "response" : "responses"}</p>
                            </>
                          )}
                        </div>
                        <span className="sr-only">View results</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>
    </main>
  );
}
