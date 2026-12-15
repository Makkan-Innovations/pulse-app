import { Check } from "lucide-react";

import { FormStateScreen } from "@/components/respondent/form-state-screen";
import { RespondentAccessNote } from "@/components/respondent/respondent-access-note";
import type { FormSettings } from "@/types/form";

export function SubmissionConfirmation({
  formTitle,
  submittedAt,
  anonymous,
  thankYouMessage,
  settings,
  viewHref,
}: {
  formTitle: string;
  submittedAt: string;
  anonymous: boolean;
  thankYouMessage?: string;
  /** When given, tells them what they will be able to see afterwards. */
  settings?: FormSettings;
  /** Where to see their answers/results, if the owner shares any. */
  viewHref?: string;
}) {
  const date = new Date(submittedAt).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });

  return (
    <FormStateScreen
      status
      tone="success"
      icon={<Check className="h-9 w-9" strokeWidth={2.4} aria-hidden="true" />}
      title="Response submitted."
    >
      <p className="text-base text-slate-500">
        {/* The owner can set their own message (settings.thankYouMessage) */}
        {thankYouMessage || "Your answers have been recorded and sent to the form owner."}
        {anonymous && " Your account is not linked to this response."}
      </p>
      <span className="max-w-full break-words rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-600">
        {formTitle} · submitted {date}
      </span>
      {settings && <RespondentAccessNote settings={settings} viewHref={viewHref} />}
    </FormStateScreen>
  );
}
