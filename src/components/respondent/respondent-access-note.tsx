import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";

import type { FormSettings, RespondentStatus } from "@/types/form";

/** What this person may see, from my-status when we have it, else settings. */
export function respondentAccess(settings: FormSettings, status?: RespondentStatus | null) {
  return {
    ownAnswers: status
      ? status.can_view_own_answers
      : Boolean(settings.show_own_answers) && !settings.anonymous,
    results: status ? status.can_view_results : Boolean(settings.show_results_to_respondents),
  };
}

/**
 * Tells a respondent, after they have submitted, what the form owner lets
 * them see, and links to it. Completed forms do not automatically expose
 * anything: each line reflects a setting the owner chose in the builder.
 */
export function RespondentAccessNote({
  settings,
  status,
  viewHref,
}: {
  settings: FormSettings;
  /** From GET /forms/{id}/my-status, when known. */
  status?: RespondentStatus | null;
  /** /f/{slug}/view. Omit where a link would leave the page (the widget). */
  viewHref?: string;
}) {
  const access = respondentAccess(settings, status);

  const items = [
    {
      allowed: access.ownAnswers,
      text: access.ownAnswers
        ? "Your answers: you can look back at them."
        : "Your answers: not shown to respondents.",
    },
    {
      allowed: access.results,
      text: access.results
        ? "Overall results: shared with respondents (totals only)."
        : "Overall results: kept private by the form owner.",
    },
  ];

  const linkLabel =
    access.ownAnswers && access.results
      ? "View your answers and results"
      : access.ownAnswers
        ? "View your answers"
        : "View results";

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3">
      <ul className="w-full space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-left text-sm text-slate-600">
        {items.map((item) => (
          <li key={item.text} className="flex items-start gap-2.5">
            {item.allowed ? (
              <Eye className="mt-0.5 h-4 w-4 flex-none text-[#050d63]" aria-hidden="true" />
            ) : (
              <EyeOff className="mt-0.5 h-4 w-4 flex-none text-slate-500" aria-hidden="true" />
            )}
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
      {viewHref && (access.ownAnswers || access.results) && (
        <Link
          href={viewHref}
          className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 shadow-sm hover:bg-slate-50"
        >
          {linkLabel}
        </Link>
      )}
    </div>
  );
}

/** One short line for dashboard cards. */
export function respondentAccessSummary(settings: FormSettings): string {
  const access = respondentAccess(settings);
  if (access.ownAnswers && access.results) return "Your answers and results are shared";
  if (access.results) return "Results are shared";
  if (access.ownAnswers) return "Your answers are viewable";
  return "Results are private";
}
