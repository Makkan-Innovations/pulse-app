"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";

import { RestoreFormDialog } from "@/components/forms/restore-form-dialog";
import { FormsTableSkeleton } from "@/components/shared/loading-state";
import { getDeletedForms } from "@/lib/forms-api";
import type { Form, FormStatus } from "@/types/form";

const statusStyles: Record<FormStatus, string> = {
  draft: "bg-slate-100 text-slate-600",
  published: "bg-green-50 text-green-700",
  closed: "bg-amber-50 text-amber-700",
};

function formatDate(iso?: string) {
  return iso
    ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "—";
}

/**
 * "Recently deleted" on the forms page: GET /forms/deleted, with a Restore
 * button on each row. The page owns the success message and the main list,
 * so restoring tells it through onRestored / onAlreadyRestored.
 */
export function DeletedForms({
  onRestored,
  onAlreadyRestored,
}: {
  onRestored: (form: Form) => void;
  onAlreadyRestored: () => void;
}) {
  const [forms, setForms] = useState<Form[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formToRestore, setFormToRestore] = useState<Form | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getDeletedForms()
      .then((data) => {
        if (!cancelled) setForms(data);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load deleted forms. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  function retry() {
    setError(null);
    setIsLoading(true);
    setReloadKey((k) => k + 1);
  }

  function removeRow(formId: string) {
    setForms((prev) => prev.filter((f) => f.form_id !== formId));
    setFormToRestore(null);
  }

  return (
    <>
      <p className="text-sm text-slate-500">
        Deleted forms are kept with their questions and responses. Restore one to put it back in your forms.
      </p>

      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {isLoading ? (
          <FormsTableSkeleton />
        ) : error ? (
          <div className="px-6 py-12 text-center text-sm text-red-600">
            {error}{" "}
            <button type="button" onClick={retry} className="font-semibold underline hover:text-red-700">
              Try again
            </button>
          </div>
        ) : forms.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <h2 className="font-semibold text-slate-900">Nothing deleted</h2>
            <p className="mt-2 text-sm text-slate-500">Forms you delete show up here, so you can bring them back.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-semibold">Form</th>
                  <th className="px-4 py-4 font-semibold">Status</th>
                  <th className="px-4 py-4 font-semibold">Responses</th>
                  <th className="px-4 py-4 font-semibold">Deleted</th>
                  <th className="px-6 py-4 text-right font-semibold">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {forms.map((form) => {
                  const title = form.title.trim() || "Untitled form";
                  return (
                    <tr key={form.form_id} className="hover:bg-slate-50">
                      <td className="px-6 py-5">
                        <p className="font-semibold text-slate-900">{title}</p>
                        <p className="mt-0.5 text-xs capitalize text-slate-500">{form.type.replace("_", " ")}</p>
                      </td>
                      <td className="px-4 py-5">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusStyles[form.status]}`}
                        >
                          {form.status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-5 text-slate-600">
                        {form.response_count === undefined
                          ? "—"
                          : `${form.response_count} ${form.response_count === 1 ? "response" : "responses"}`}
                      </td>
                      <td className="whitespace-nowrap px-4 py-5 text-slate-500">{formatDate(form.deleted_at)}</td>
                      <td className="whitespace-nowrap px-6 py-5 text-right">
                        <button
                          type="button"
                          onClick={() => setFormToRestore(form)}
                          aria-label={`Restore ${title}`}
                          className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#050d63]/30"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          Restore
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <RestoreFormDialog
        form={formToRestore}
        onClose={() => setFormToRestore(null)}
        onRestored={(restored) => {
          removeRow(restored.form_id);
          onRestored(restored);
        }}
        onGone={(formId) => {
          removeRow(formId);
          onAlreadyRestored();
        }}
      />
    </>
  );
}
