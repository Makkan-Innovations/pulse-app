"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, CircleCheck, FileText } from "lucide-react";

import { respondentAccessSummary } from "@/components/respondent/respondent-access-note";
import { getAvailableForms, isFormClosed } from "@/lib/forms-api";
import type { Form } from "@/types/form";

/**
 * The respondent's dashboard. Forms are split by state rather than hidden
 * once answered, so people can see "I completed this" instead of wondering
 * where a form went.
 */
export function RespondentForms() {
  const [forms, setForms] = useState<Form[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAvailableForms()
      .then((available) => {
        if (!cancelled) {
          setForms(available.filter((form) => form.status === "published" && !isFormClosed(form)));
        }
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

  const pending = forms.filter((form) => !form.has_responded);
  const completed = forms.filter((form) => form.has_responded);

  return (
    <main className="w-full flex-1">
      <header className="border-b border-slate-200 bg-white px-4 py-5 sm:px-8">
        <h1 className="text-2xl font-semibold text-slate-900">My forms</h1>
        <p className="mt-1 text-sm text-slate-500">
          Forms waiting for your response, and the ones you have already completed.
        </p>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 p-4 sm:p-8">
        {isLoading && (
          <p role="status" className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
            Loading your forms…
          </p>
        )}
        {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}

        {!isLoading && !error && (
          <>
            <FormSection
              id="available-forms"
              title="Available"
              count={pending.length}
              empty={
                <EmptySection
                  icon={<FileText className="h-6 w-6" aria-hidden="true" />}
                  title="You’re all caught up"
                  text="There are no forms waiting for your response right now."
                />
              }
            >
              {pending.map((form) => (
                <FormCard key={form.form_id} form={form} completed={false} />
              ))}
            </FormSection>

            <FormSection
              id="completed-forms"
              title="Completed"
              count={completed.length}
              empty={
                <EmptySection
                  icon={<CircleCheck className="h-6 w-6" aria-hidden="true" />}
                  title="Nothing completed yet"
                  text="Forms you submit will appear here, so you can see what you have taken part in."
                />
              }
            >
              {completed.map((form) => (
                <FormCard key={form.form_id} form={form} completed />
              ))}
            </FormSection>
          </>
        )}
      </div>
    </main>
  );
}

function FormSection({
  id,
  title,
  count,
  empty,
  children,
}: {
  id: string;
  title: string;
  count: number;
  empty: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="flex items-center gap-2 text-lg font-semibold text-slate-900">
        {title}
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
          {count}
        </span>
      </h2>
      <div className="mt-4">
        {count === 0 ? empty : <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</ul>}
      </div>
    </section>
  );
}

function EmptySection({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e4e9fd] text-[#050d63]">
        {icon}
      </span>
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      <p className="max-w-sm text-sm text-slate-500">{text}</p>
    </div>
  );
}

function FormCard({ form, completed }: { form: Form; completed: boolean }) {
  // Completed one-response forms open to the "already responded" screen;
  // forms that allow more than one response can be answered again.
  const canRespondAgain = completed && !form.settings.one_response;
  const action = !completed ? "Fill out form" : canRespondAgain ? "Respond again" : "View status";

  return (
    <li>
      <Link
        href={`/f/${encodeURIComponent(form.share_slug ?? "")}`}
        className="group flex h-full min-h-44 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-[#c4ccef] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#050d63]"
      >
        <div className="flex items-start justify-between gap-4">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              completed ? "bg-green-50 text-green-700" : "bg-[#e4e9fd] text-[#050d63]"
            }`}
          >
            {completed ? (
              <CircleCheck className="h-5 w-5" aria-hidden="true" />
            ) : (
              <FileText className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              completed ? "bg-slate-100 text-slate-700" : "bg-green-50 text-green-700"
            }`}
          >
            {completed ? "Submitted" : "Ready to fill"}
          </span>
        </div>
        <h3 className="mt-4 break-words text-lg font-semibold text-slate-900">{form.title}</h3>
        {form.description && (
          <p className="mt-1 line-clamp-2 break-words text-sm text-slate-500">{form.description}</p>
        )}
        {completed && (
          <p className="mt-2 text-xs font-medium text-slate-500">{respondentAccessSummary(form.settings)}</p>
        )}
        <span className="mt-auto inline-flex items-center gap-2 pt-4 text-sm font-semibold text-[#050d63]">
          {action}
          <ArrowUpRight
            className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </span>
      </Link>
    </li>
  );
}
