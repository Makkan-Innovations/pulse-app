import Link from "next/link";
import { CircleCheck } from "lucide-react";

import { RespondentAccessNote } from "@/components/respondent/respondent-access-note";
import type { FormSettings } from "@/types/form";

/**
 * Shown instead of the questions when a one-response-per-person form has
 * already been answered by the signed-in person. Detected before the form
 * renders (see getMyResponseStatus), and again if the server refuses a
 * submission with 409, so nobody fills a whole form only to be turned away.
 */
export function AlreadyRespondedState({
  formTitle,
  settings,
  showBackLink,
}: {
  formTitle: string;
  settings: FormSettings;
  /** Respondents get a way back to their forms list. */
  showBackLink: boolean;
}) {
  return (
    <section
      role="status"
      className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-14 text-center sm:py-20"
    >
      <span className="flex h-18 w-18 items-center justify-center rounded-3xl bg-green-100 text-green-600">
        <CircleCheck className="h-9 w-9" aria-hidden="true" />
      </span>
      <h1 className="text-[26px] font-semibold tracking-tight text-slate-900 sm:text-[32px]">
        You have already responded to this form.
      </h1>
      <p className="text-base text-slate-500">
        This form accepts one response per person, and we have yours. There is
        nothing more you need to do.
      </p>
      <span className="max-w-full break-words rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-600">
        {formTitle}
      </span>
      <RespondentAccessNote settings={settings} />
      {showBackLink && (
        <Link
          href="/forms"
          className="mt-2 inline-flex h-11 items-center justify-center rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white transition hover:bg-[#0a1580]"
        >
          Back to my forms
        </Link>
      )}
    </section>
  );
}
