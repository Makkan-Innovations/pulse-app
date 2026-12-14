import { Eye, EyeOff } from "lucide-react";

import type { FormSettings } from "@/types/form";

/**
 * Tells a respondent, after they have submitted, what the form owner lets
 * them see. Completed forms do not automatically expose anything: each line
 * reflects a setting the owner chose in the builder.
 *
 * Viewing answers/results needs backend endpoints that are not live yet
 * (see README, "Backend endpoints the frontend is waiting for"), so an
 * allowed item says it is not published yet rather than linking nowhere.
 */
export function RespondentAccessNote({ settings }: { settings: FormSettings }) {
  const ownAnswers = Boolean(settings.show_own_answers) && !settings.anonymous;
  const results = Boolean(settings.show_results_to_respondents);

  const items = [
    {
      allowed: ownAnswers,
      text: ownAnswers
        ? "Your answers: the form owner lets you look back at them. They are not available to view yet."
        : "Your answers: not shown to respondents.",
    },
    {
      allowed: results,
      text: results
        ? "Overall results: the form owner will share them. They have not been published yet."
        : "Overall results: kept private by the form owner.",
    },
  ];

  return (
    <ul className="w-full max-w-md space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-left text-sm text-slate-600">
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
  );
}

/** One short line for dashboard cards. */
export function respondentAccessSummary(settings: FormSettings): string {
  const ownAnswers = Boolean(settings.show_own_answers) && !settings.anonymous;
  const results = Boolean(settings.show_results_to_respondents);
  if (ownAnswers && results) return "Your answers and results will be shared";
  if (results) return "Results will be shared";
  if (ownAnswers) return "Your answers will be viewable";
  return "Results are private";
}
