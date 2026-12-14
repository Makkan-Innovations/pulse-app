"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, CircleCheck, FileText } from "lucide-react";

import { respondentAccess } from "@/components/respondent/respondent-access-note";
import { getAvailableForms, getCompletedForms, isFormClosed } from "@/lib/forms-api";
import type { CompletedForm, Form } from "@/types/form";

type ListState<T> = { kind: "loading" } | { kind: "error" } | { kind: "ready"; forms: T[] };

/**
 * The respondent's dashboard. Forms are split by state rather than hidden
 * once answered, so people can see "I completed this" instead of wondering
 * where a form went.
 *
 * Available = GET /forms/available (open forms not yet answered).
 * Completed = GET /forms/completed (everything submitted, closed ones too).
 * Each list loads on its own, so one failing never hides the other.
 */
export function RespondentForms() {
  const [available, setAvailable] = useState<ListState<Form>>({ kind: "loading" });
  const [completed, setCompleted] = useState<ListState<CompletedForm>>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    getAvailableForms()
      .then((forms) => {
        if (cancelled) return;
        setAvailable({
          kind: "ready",
          // Answered forms live under Completed (with "Respond again" if allowed)
          forms: forms.filter(
            (form) => form.status === "published" && !isFormClosed(form) && !form.has_responded,
          ),
        });
      })
      .catch(() => {
        if (!cancelled) setAvailable({ kind: "error" });
      });
    getCompletedForms()
      .then((forms) => {
        if (!cancelled) setCompleted({ kind: "ready", forms });
      })
      .catch(() => {
        if (!cancelled) setCompleted({ kind: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="w-full flex-1">
      <header className="border-b border-slate-200 bg-white px-4 py-5 sm:px-8">
        <h1 className="text-2xl font-semibold text-slate-900">My forms</h1>
        <p className="mt-1 text-sm text-slate-500">
          Forms waiting for your response, and the ones you have already completed.
        </p>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 p-4 sm:p-8">
        <FormSection
          id="available-forms"
          title="Available"
          state={available}
          what="available forms"
          empty={
            <EmptySection
              icon={<FileText className="h-6 w-6" aria-hidden="true" />}
              title="You’re all caught up"
              text="There are no forms waiting for your response right now."
            />
          }
          renderCard={(form) => <AvailableCard key={form.form_id} form={form} />}
        />

        <FormSection
          id="completed-forms"
          title="Completed"
          state={completed}
          what="completed forms"
          empty={
            <EmptySection
              icon={<CircleCheck className="h-6 w-6" aria-hidden="true" />}
              title="Nothing completed yet"
              text="Forms you submit will appear here, so you can see what you have taken part in."
            />
          }
          renderCard={(form) => <CompletedCard key={form.form_id} form={form} />}
        />
      </div>
    </main>
  );
}

function FormSection<T extends Form>({
  id,
  title,
  state,
  what,
  empty,
  renderCard,
}: {
  id: string;
  title: string;
  state: ListState<T>;
  what: string;
  empty: ReactNode;
  renderCard: (form: T) => ReactNode;
}) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="flex items-center gap-2 text-lg font-semibold text-slate-900">
        {title}
        {state.kind === "ready" && (
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
            {state.forms.length}
          </span>
        )}
      </h2>
      <div className="mt-4">
        {state.kind === "loading" && (
          <p role="status" className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-500">
            Loading {what}…
          </p>
        )}
        {state.kind === "error" && (
          <p role="alert" className="text-sm font-medium text-red-600">
            Could not load your {what}. Reload the page to try again.
          </p>
        )}
        {state.kind === "ready" &&
          (state.forms.length === 0 ? (
            empty
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{state.forms.map(renderCard)}</ul>
          ))}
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

const cardClass =
  "group flex h-full min-h-44 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-[#c4ccef] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#050d63]";

function CardAction({ children }: { children: ReactNode }) {
  return (
    <span className="mt-auto inline-flex items-center gap-2 pt-4 text-sm font-semibold text-[#050d63]">
      {children}
      <ArrowUpRight
        className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
        aria-hidden="true"
      />
    </span>
  );
}

function slugHref(form: Form, suffix = "") {
  return `/f/${encodeURIComponent(form.share_slug ?? "")}${suffix}`;
}

function AvailableCard({ form }: { form: Form }) {
  return (
    <li>
      <Link href={slugHref(form)} className={cardClass}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e4e9fd] text-[#050d63]">
            <FileText className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
            Ready to fill
          </span>
        </div>
        <h3 className="mt-4 break-words text-lg font-semibold text-slate-900">{form.title}</h3>
        {form.description && (
          <p className="mt-1 line-clamp-2 break-words text-sm text-slate-500">{form.description}</p>
        )}
        <CardAction>Fill out form</CardAction>
      </Link>
    </li>
  );
}

function CompletedCard({ form }: { form: CompletedForm }) {
  const access = respondentAccess(form.settings);
  const canView = access.ownAnswers || access.results;
  const submittedOn = new Date(form.last_submitted_at).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  // Respond again (when allowed) > view what is shared > the form's own status page
  const [href, action] = form.can_respond_again
    ? [slugHref(form), "Respond again"]
    : canView
      ? [slugHref(form, "/view"), access.ownAnswers ? "View your answers" : "View results"]
      : [slugHref(form), "View status"];

  return (
    <li>
      <Link href={href} className={cardClass}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-50 text-green-700">
            <CircleCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            {form.accepting_responses ? "Submitted" : "Submitted · Closed"}
          </span>
        </div>
        <h3 className="mt-4 break-words text-lg font-semibold text-slate-900">{form.title}</h3>
        {form.description && (
          <p className="mt-1 line-clamp-2 break-words text-sm text-slate-500">{form.description}</p>
        )}
        <p className="mt-2 text-xs font-medium text-slate-500">
          {form.submission_count > 1 ? `${form.submission_count} responses · last ` : "Submitted "}
          {submittedOn}
          {!canView && " · Results are private"}
        </p>
        <CardAction>{action}</CardAction>
      </Link>
    </li>
  );
}
