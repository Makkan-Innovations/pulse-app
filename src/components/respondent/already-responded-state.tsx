import Link from "next/link";
import { CircleCheck } from "lucide-react";

import { FormStateScreen } from "@/components/respondent/form-state-screen";
import { RespondentAccessNote } from "@/components/respondent/respondent-access-note";
import type { FormSettings, RespondentStatus } from "@/types/form";

/**
 * Shown instead of the questions when a one-response-per-person form has
 * already been answered by the signed-in person. Detected before the form
 * renders (see getMyResponseStatus), and again if the server refuses a
 * submission with 409, so nobody fills a whole form only to be turned away.
 */
export function AlreadyRespondedState({
  formTitle,
  settings,
  status,
  viewHref,
  showBackLink,
}: {
  formTitle: string;
  settings: FormSettings;
  status?: RespondentStatus | null;
  viewHref?: string;
  /** Respondents get a way back to their forms list. */
  showBackLink: boolean;
}) {
  return (
    <FormStateScreen
      status
      tone="success"
      icon={<CircleCheck className="h-9 w-9" aria-hidden="true" />}
      title="You have already responded to this form."
    >
      <p className="text-base text-slate-500">
        This form accepts one response per person, and we have yours. There is
        nothing more you need to do.
      </p>
      <span className="max-w-full break-words rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-600">
        {formTitle}
      </span>
      <RespondentAccessNote settings={settings} status={status} viewHref={viewHref} />
      {showBackLink && (
        <Link
          href="/forms"
          className="mt-2 inline-flex h-11 items-center justify-center rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white transition hover:bg-[#0a1580]"
        >
          Back to my forms
        </Link>
      )}
    </FormStateScreen>
  );
}
