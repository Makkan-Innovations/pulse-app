import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { Switch } from "@/components/ui/switch";
import { getActiveRespondents } from "@/lib/invitations-api";
import type { User } from "@/types/auth";
import type { FormSettings, FormType } from "@/types/form";

type Props = {
  settings: FormSettings;
  formType: FormType;
  canDelete: boolean;
  onSettingsChange: (patch: Partial<FormSettings>) => void;
  onTypeChange: (type: FormType) => void;
  onDelete: () => void;
};

const FORM_TYPES: { value: FormType; label: string }[] = [
  { value: "feedback", label: "Feedback" },
  { value: "job_application", label: "Job application" },
  { value: "poll", label: "Poll" },
  { value: "survey", label: "Survey" },
];

const note =
  "mt-2 border-l-2 border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-500";

// Brand colours for the shadcn switch (its default "primary" is near-black)
const switchClass = "data-checked:bg-[#050d63]";

// Today as "YYYY-MM-DD" in the creator's timezone (toISOString() would use
// UTC, which is a different day for part of the night in Lagos).
export function todayLocal() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** One setting: a label + switch on one row, a plain-language note below. */
function SettingRow({
  id,
  label,
  checked,
  disabled,
  onChange,
  children,
}: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode; // the explanation
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label
          htmlFor={id}
          className={`text-sm ${disabled ? "text-slate-400" : "text-slate-800"}`}
        >
          {label}
        </label>
        <Switch
          id={id}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onChange}
          aria-describedby={`${id}-note`}
          className={switchClass}
        />
      </div>
      <p id={`${id}-note`} className={note}>
        {children}
      </p>
    </div>
  );
}

export function SettingsPanel({
  settings,
  formType,
  canDelete,
  onSettingsChange,
  onTypeChange,
  onDelete,
}: Props) {
  const [respondents, setRespondents] = useState<User[]>([]);
  const [respondentsError, setRespondentsError] = useState<string | null>(null);
  const [loadingRespondents, setLoadingRespondents] = useState(false);

  useEffect(() => {
    if (settings.invitation_recipient_mode !== "selected") return;
    let cancelled = false;
    setLoadingRespondents(true);
    setRespondentsError(null);
    getActiveRespondents()
      .then((users) => {
        if (!cancelled) setRespondents(users);
      })
      .catch(() => {
        if (!cancelled) setRespondentsError("Could not load active respondent accounts.");
      })
      .finally(() => {
        if (!cancelled) setLoadingRespondents(false);
      });
    return () => {
      cancelled = true;
    };
  }, [settings.invitation_recipient_mode]);

  function toggleRecipient(id: string) {
    const selected = settings.invitation_recipient_ids ?? [];
    onSettingsChange({
      invitation_recipient_ids: selected.includes(id)
        ? selected.filter((recipientId) => recipientId !== id)
        : [...selected, id],
    });
  }

  return (
    <div className="space-y-5">
      <section className="space-y-4 border-b border-slate-200 pb-5">
        <div>
          <label htmlFor="invitation-send-mode" className="text-sm font-medium text-slate-800">
            Email invitations
          </label>
          <p className={note}>Choose when this form sends its invitation email.</p>
          <select
            id="invitation-send-mode"
            value={settings.invitation_send_mode ?? "manual"}
            onChange={(event) =>
              onSettingsChange({ invitation_send_mode: event.target.value as FormSettings["invitation_send_mode"] })
            }
            className="mt-2 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-[#050d63]"
          >
            <option value="manual">Send manually</option>
            <option value="on_publish">Send when published</option>
          </select>
        </div>

        <div>
          <label htmlFor="invitation-recipient-mode" className="text-sm font-medium text-slate-800">
            Recipients
          </label>
          <p className={note}>Only active respondent accounts can receive invitations.</p>
          <select
            id="invitation-recipient-mode"
            value={settings.invitation_recipient_mode ?? "all_active"}
            onChange={(event) =>
              onSettingsChange({
                invitation_recipient_mode: event.target.value as FormSettings["invitation_recipient_mode"],
                invitation_recipient_ids: event.target.value === "selected"
                  ? settings.invitation_recipient_ids ?? []
                  : [],
              })
            }
            className="mt-2 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-[#050d63]"
          >
            <option value="all_active">All active respondents</option>
            <option value="selected">Selected respondents</option>
          </select>
        </div>

        {settings.invitation_recipient_mode === "selected" && (
          <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3">
            {loadingRespondents && <p className="text-sm text-slate-500">Loading active respondents…</p>}
            {respondentsError && <p role="alert" className="text-sm text-red-600">{respondentsError}</p>}
            {!loadingRespondents && !respondentsError && respondents.length === 0 && (
              <p className="text-sm text-slate-500">No active respondent accounts found.</p>
            )}
            {respondents.map((user) => (
              <label key={user.id} className="flex cursor-pointer items-start gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={(settings.invitation_recipient_ids ?? []).includes(user.id)}
                  onChange={() => toggleRecipient(user.id)}
                  className="mt-0.5 accent-[#050d63]"
                />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{user.name}</span>
                  <span className="block truncate text-xs text-slate-500">{user.email}</span>
                </span>
              </label>
            ))}
          </div>
        )}
      </section>

      <SettingRow
        id="setting-anonymous"
        label="Anonymous responses"
        checked={settings.anonymous}
        // Anonymous forms cannot limit one response per person
        onChange={(value) =>
          onSettingsChange({
            anonymous: value,
            one_response: value ? false : settings.one_response,
            show_own_answers: value ? false : settings.show_own_answers,
          })
        }
      >
        {settings.anonymous ? (
          <>
            <b className="font-semibold text-slate-700">On:</b> anyone with the
            link can answer without signing in. Pulse does not attach the
            respondent&apos;s account to the response, even when they are signed
            in. If your questions ask for names, email addresses, or other
            identifying details, responses may still identify the respondent.
          </>
        ) : (
          <>
            <b className="font-semibold text-slate-700">Off:</b> people sign in
            before answering, so each response is linked to the person who sent
            it. Turn this on if people should feel safe being honest.
          </>
        )}
      </SettingRow>

      <SettingRow
        id="setting-one-response"
        label="One response per person"
        checked={settings.one_response}
        disabled={settings.anonymous}
        onChange={(value) => onSettingsChange({ one_response: value })}
      >
        {settings.anonymous
          ? "Not available while answers are anonymous: we would need to know who answered to stop a second response."
          : settings.one_response
            ? "Each person can submit once. A second try is refused with a message saying they have already answered."
            : "People can submit more than once — useful for logs or repeated check-ins."}
      </SettingRow>

      {/* What respondents can see after submitting */}
      <SettingRow
        id="setting-show-own-answers"
        label="Respondents can see their answers"
        checked={Boolean(settings.show_own_answers) && !settings.anonymous}
        disabled={settings.anonymous}
        onChange={(value) => onSettingsChange({ show_own_answers: value })}
      >
        {settings.anonymous
          ? "Not available while answers are anonymous: responses are not linked to an account."
          : settings.show_own_answers
            ? "After submitting, each person can look back at the answers they gave."
            : "People only see a confirmation that they submitted, not their answers."}
      </SettingRow>

      <SettingRow
        id="setting-show-results"
        label="Share results with respondents"
        checked={Boolean(settings.show_results_to_respondents)}
        onChange={(value) => onSettingsChange({ show_results_to_respondents: value })}
      >
        {settings.show_results_to_respondents
          ? settings.anonymous
            ? "Anyone with the link can see the overall totals: an anonymous form cannot check who responded. Written answers, files and names are never shared."
            : "People who responded can see the overall totals. Written answers, files and names are never shared."
          : "Results stay private to you and admins. You can change this at any time, even after responses come in."}
      </SettingRow>

      {/* Deadline */}
      <div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="setting-deadline" className="text-sm text-slate-800">
            Deadline
          </label>
          <div className="flex items-center gap-2">
            <input
              id="setting-deadline"
              type="date"
              min={todayLocal()}
              value={settings.deadline ?? ""}
              onChange={(e) =>
                onSettingsChange({ deadline: e.target.value || null })
              }
              aria-describedby="setting-deadline-note"
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-800 outline-none focus:border-[#050d63]"
            />
            {settings.deadline && (
              <button
                type="button"
                onClick={() => onSettingsChange({ deadline: null })}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Clear
              </button>
            )}
          </div>
        </div>
        <p id="setting-deadline-note" className={note}>
          {settings.deadline
            ? "Responses are accepted until the end of that day (11:59 pm your time). After that, the link shows a “closed” message. Results and exports stay available."
            : "No deadline: the form stays open until you close it."}
        </p>
      </div>

      {/* Form type */}
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="form-type" className="text-sm text-slate-800">
          Form type
        </label>
        <select
          id="form-type"
          value={formType}
          onChange={(e) => onTypeChange(e.target.value as FormType)}
          className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-800 outline-none focus:border-[#050d63]"
        >
          {FORM_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {canDelete && (
        <div className="border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onDelete}
            className="text-sm font-semibold text-red-600 hover:underline"
          >
            Delete this form
          </button>
        </div>
      )}
    </div>
  );
}
