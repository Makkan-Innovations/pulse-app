import { Lock } from "lucide-react";

import { FormStateScreen } from "@/components/respondent/form-state-screen";

export function ClosedFormState({ deadline }: { deadline: string | null }) {
  const closedOn = deadline
    ? new Date(`${deadline}T00:00:00`).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <FormStateScreen
      tone="closed"
      icon={<Lock className="h-8 w-8" aria-hidden="true" />}
      title="This form has closed."
    >
      <p className="text-base text-slate-500">
        {closedOn
          ? `It stopped accepting responses on ${closedOn}.`
          : "It is no longer accepting responses."}{" "}
        Contact the person who shared it with you if you believe this is an
        error.
      </p>
    </FormStateScreen>
  );
}
