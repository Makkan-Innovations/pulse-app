"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, ChevronRight } from "lucide-react";

import { FormStatusBadge } from "@/components/forms/forms-status-badge";
import { FormsTableSkeleton } from "@/components/shared/loading-state";
import { getForms } from "@/lib/forms-api";
import type { Form } from "@/types/form";

/**
 * Sidebar "Results": every form that can have responses (published or
 * closed), each linking to its own results page. Drafts are left out —
 * they cannot have responses yet.
 */
export default function ResultsIndexPage() {
  const [forms, setForms] = useState<Form[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getForms()
      .then((all) => {
        if (cancelled) return;
        setForms(all.filter((f) => f.status !== "draft"));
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

  return (
    <main className="w-full flex-1">
      <header className="border-b border-slate-200 bg-white px-4 py-5 sm:px-8">
        <h1 className="text-2xl font-semibold text-slate-900">Results</h1>
        <p className="mt-1 text-sm text-slate-500">
          Pick a form to read its responses and export them.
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
          <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {forms.map((form) => (
              <li key={form.form_id}>
                <Link
                  href={`/forms/${form.form_id}/results`}
                  className="flex items-center gap-4 px-5 py-4 transition hover:bg-slate-50 focus-visible:bg-slate-50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">{form.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                      <FormStatusBadge status={form.status} />
                      <span>
                        {form.question_count ?? form.questions.length}{" "}
                        {(form.question_count ?? form.questions.length) === 1 ? "question" : "questions"}
                      </span>
                    </div>
                  </div>
                  <span className="hidden text-sm font-medium text-[#050d63] sm:inline">
                    View results
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
