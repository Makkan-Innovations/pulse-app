"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AddQuestionPanel } from "@/components/builder/add-question-panel";
import { DeleteFormDialog } from "@/components/forms/delete-form-dialog";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { QuestionCard } from "@/components/builder/question-card";
import {
  SettingsPanel,
  todayLocal,
} from "@/components/builder/question-settings";
import { useDragReorder } from "@/hooks/use-drag-reorder";
import { createEmptyForm, createQuestion } from "@/lib/form-defaults";
import { RespondentForm } from "@/components/respondent/respondent-form";
import {
  createForm,
  PartialSaveError,
  publishForm,
  updateForm,
} from "@/lib/forms-api";
import type {
  Form,
  FormQuestion,
  FormSettings,
  FormStatus,
  FormType,
  QuestionType,
} from "@/types/form";

type PanelTab = "add" | "preview" | "settings";

const panelCard =
  "scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";

export function FormBuilder({
  initialForm,
  templateForm,
}: {
  initialForm?: Form; // an existing, already-saved draft
  templateForm?: Form; // a starting point that has not been saved yet
}) {
  const router = useRouter();

  // The whole form lives in one piece of state
  const [form, setForm] = useState<Form>(
    () => initialForm ?? templateForm ?? createEmptyForm(),
  );

  // Has this form been saved to the API yet? (decides create vs update)
  const [isPersisted, setIsPersisted] = useState(Boolean(initialForm));
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panelTab, setPanelTab] = useState<PanelTab>("add");
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // The question just added, so its title box can take focus
  const [newQuestionId, setNewQuestionId] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // Warn before closing or reloading the tab with unsaved edits
  useEffect(() => {
    if (!isDirty) return;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  // Bring a new error into view: the Save/Publish buttons can be far from it
  useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [error]);

  /* ---------- Editing helpers ---------- */

  // Every edit goes through here so we know there are unsaved changes
  function change(updater: (prev: Form) => Form) {
    setForm(updater);
    setIsDirty(true);
  }

  function updateQuestion(id: string, patch: Partial<FormQuestion>) {
    change((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === id ? { ...q, ...patch } : q,
      ),
    }));
  }

  function updateConfig(
    id: string,
    patch: NonNullable<FormQuestion["config"]>,
  ) {
    change((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === id ? { ...q, config: { ...q.config, ...patch } } : q,
      ),
    }));
  }

  function addQuestion(type: QuestionType) {
    const question = createQuestion(type);
    setNewQuestionId(question.id);
    change((prev) => ({
      ...prev,
      questions: [...prev.questions, question],
    }));
  }

  // The question waiting for "Delete this question?" to be answered
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const pendingDelete = form.questions.find((q) => q.id === pendingDeleteId);

  function removeQuestion(id: string) {
    change((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => q.id !== id),
    }));
  }

  function deleteQuestion(id: string) {
    // Only ask when there is typed work to lose
    const question = form.questions.find((q) => q.id === id);
    if (question?.label.trim()) {
      setPendingDeleteId(id);
      return;
    }
    removeQuestion(id);
  }

  // Screen-reader message after a reorder (read out by the live region)
  const [moveAnnouncement, setMoveAnnouncement] = useState("");

  // One reorder for both drag-and-drop and the arrow keys:
  // take the question out at `from`, put it back in at `to`.
  function reorderQuestion(from: number, to: number) {
    const total = form.questions.length;
    if (from === to || to < 0 || to >= total) return;

    change((prev) => {
      const next = [...prev.questions];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { ...prev, questions: next };
    });
    setMoveAnnouncement(`Question moved to position ${to + 1} of ${total}.`);
  }

  const { getHandleProps, setItemRef, draggingIndex, dropIndex, dragOffsetY } =
    useDragReorder(form.questions.length, reorderQuestion);

  function updateSettings(patch: Partial<FormSettings>) {
    change((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  }

  /* ---------- Validation + saving ---------- */

  function validate(): string | null {
    if (!form.title.trim()) return "Give your form a title.";
    if (form.questions.length === 0) return "Add at least one question.";
    // "YYYY-MM-DD" strings compare correctly as plain text
    if (form.settings.deadline && form.settings.deadline < todayLocal()) {
      return "The deadline is in the past. Pick today or a later date, or clear it in Settings.";
    }

    for (let i = 0; i < form.questions.length; i++) {
      const q = form.questions[i];
      const n = i + 1;

      if (!q.label.trim()) return `Question ${n} needs a title.`;

      if (q.type === "multiple_choice") {
        const filled = (q.config?.options ?? []).filter((o) => o.trim());
        if (filled.length < 2) return `Question ${n} needs at least 2 options.`;
      }

      if (q.type === "file_upload" && !q.config?.allowed_file_types?.length) {
        return `Question ${n} needs at least one allowed file type.`;
      }
    }

    return null;
  }

  // Tidy the form before it goes to the API
  function buildPayload(status: FormStatus): Form {
    return {
      ...form,
      status,
      title: form.title.trim(),
      description: form.description?.trim() || undefined,
      questions: form.questions.map((q) => ({
        ...q,
        label: q.label.trim(),
        help_text: q.help_text?.trim() || undefined,
        config:
          q.type === "multiple_choice"
            ? {
                ...q.config,
                options: (q.config?.options ?? [])
                  .map((o) => o.trim())
                  .filter(Boolean),
              }
            : q.config,
      })),
    };
  }

  async function save(status: FormStatus) {
    if (
      status === "published" &&
      form.settings.invitation_recipient_mode === "selected" &&
      !(form.settings.invitation_recipient_ids?.length)
    ) {
      setError("Select at least one active respondent before publishing this form.");
      return;
    }

    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }

    setError(null);
    setIsSaving(true);

    let draftSaved = false;
    try {
      const payload = buildPayload(status);

      // Always save the content as a draft first...
      const draft = { ...payload, status: "draft" as const };
      const saved = isPersisted
        ? await updateForm(draft.form_id, draft)
        : await createForm(draft);

      if (!saved) throw new Error("Nothing was saved");
      draftSaved = true;

      setForm(saved);
      setIsPersisted(true);
      setIsDirty(false);
      setNewQuestionId(null);

      // A new form now has a real id: point the address bar at it, so a
      // reload opens this draft instead of a blank /forms/new/... builder.
      // (replaceState keeps this component mounted — no refetch, no flash.)
      if (!isPersisted) {
        window.history.replaceState(null, "", `/forms/${saved.form_id}`);
      }

      // ...then publishing is its own step (POST /forms/{id}/publish),
      // which returns the form with its share slug.
      if (status === "published") {
        const published = await publishForm(saved.form_id);
        router.push(`/forms/${published.form_id}`);
      }
    } catch (err) {
      if (err instanceof PartialSaveError) {
        // The form exists on the server now: from here on, Save must
        // update it (not create a second copy). Edits stay unsaved.
        setForm((prev) => ({ ...prev, form_id: err.formId }));
        setIsPersisted(true);
        window.history.replaceState(null, "", `/forms/${err.formId}`);
        setError(
          "Your form was created, but some questions did not save. Click Save draft to try again.",
        );
        return;
      }
      setError(
        draftSaved
          ? "Your draft is saved, but publishing failed. Please try Publish again."
          : "Could not save the form. Please try again.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  /* ---------- Right-hand panel tabs ---------- */

  function goTo(tab: PanelTab) {
    setPanelTab(tab);
    document
      .getElementById(`panel-${tab}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const statusText = isSaving
    ? "Saving..."
    : isDirty
      ? "Unsaved changes"
      : isPersisted
        ? "All changes saved"
        : "Not saved yet";

  return (
    <main className="w-full flex-1">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-slate-200 bg-white px-4 sm:px-8 py-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <input
            value={form.title}
            onChange={(e) =>
              change((prev) => ({ ...prev, title: e.target.value }))
            }
            placeholder="Untitled form"
            aria-label="Form title"
            // A blank new form: start typing the title straight away
            autoFocus={!initialForm && !templateForm}
            className="w-full bg-transparent text-2xl font-semibold text-slate-900 outline-none placeholder:text-slate-400"
          />
          <div className="mt-2 flex items-center gap-3 text-sm text-slate-500">
            <Badge className="h-6 rounded-full bg-slate-100 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100">
              Draft
            </Badge>
            <span>{statusText}</span>
          </div>
        </div>

        <div className="flex w-full items-center gap-3 lg:w-auto">
          <Button
            type="button"
            variant="outline"
            onClick={() => goTo("preview")}
            className="h-11 flex-1 rounded-xl px-4 lg:flex-none font-semibold"
          >
            Preview
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            onClick={() => save("draft")}
            className="h-11 flex-1 rounded-xl px-4 lg:flex-none font-semibold"
          >
            Save draft
          </Button>
          <Button
            type="button"
            disabled={isSaving}
            onClick={() => save("published")}
            className="h-11 flex-1 rounded-xl lg:flex-none bg-[#050d63] px-5 font-semibold hover:bg-[#0a1580]"
          >
            Publish
          </Button>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-7xl gap-6 p-4 sm:p-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left: questions */}
        <div className="space-y-4">
          {error && (
            <Alert
              ref={errorRef}
              variant="destructive"
              className="rounded-xl border-red-200 bg-red-50 px-4 py-3 text-red-700 *:data-[slot=alert-description]:text-red-700"
            >
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <textarea
            value={form.description ?? ""}
            onChange={(e) =>
              change((prev) => ({ ...prev, description: e.target.value }))
            }
            rows={2}
            placeholder="Add a description — optional"
            aria-label="Form description"
            className="w-full resize-none rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:border-[#050d63]"
          />

          {form.questions.length === 0 && (
            <p className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500">
              No questions yet. Pick a question type under
              &ldquo;Add&rdquo;, or use the button below.
            </p>
          )}

          {/* Polite live region: announces where a moved question landed */}
          <p role="status" className="sr-only">
            {moveAnnouncement}
          </p>

          {form.questions.map((question, index) => {
            const isDragging = index === draggingIndex;
            // The drop line sits on the question at the landing spot:
            // above it when moving up, below it when moving down.
            const dropEdge =
              dropIndex === index && draggingIndex !== null
                ? dropIndex < draggingIndex
                  ? "top"
                  : "bottom"
                : null;

            return (
              <div
                key={question.id}
                ref={setItemRef(index)}
                className={`relative ${isDragging ? "z-10" : ""}`}
                style={
                  isDragging
                    ? { transform: `translateY(${dragOffsetY}px)` }
                    : undefined
                }
              >
                {dropEdge && (
                  <div
                    aria-hidden="true"
                    className={`absolute inset-x-2 h-1 rounded-full bg-[#050d63] ${
                      dropEdge === "top" ? "-top-2.5" : "-bottom-2.5"
                    }`}
                  />
                )}
                <QuestionCard
                  question={question}
                  number={index + 1}
                  autoFocus={question.id === newQuestionId}
                  isDragging={isDragging}
                  dragHandleProps={getHandleProps(index)}
                  onChange={(patch: Partial<FormQuestion>) =>
                    updateQuestion(question.id, patch)
                  }
                  onConfigChange={(patch: NonNullable<FormQuestion["config"]>) =>
                    updateConfig(question.id, patch)
                  }
                  onDelete={() => deleteQuestion(question.id)}
                />
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => addQuestion("short_text")}
            className="w-full rounded-2xl border border-dashed border-[#050d63] bg-[#f3f5ff] py-4 text-sm font-semibold text-[#050d63] transition hover:bg-[#e4e9fd]"
          >
            + Add a question
          </button>
        </div>

        {/* Right: add / preview / settings */}
        <aside className="space-y-4">
          <div className="grid grid-cols-3 rounded-xl bg-slate-100 p-1">
            {(
              [
                ["add", "Add"],
                ["preview", "Preview"],
                ["settings", "Settings"],
              ] as const
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => goTo(tab)}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  panelTab === tab
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <section id="panel-add" className={panelCard}>
            <AddQuestionPanel onAdd={addQuestion} />
          </section>

          <section id="panel-preview" className={panelCard}>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Live preview
            </p>
            <p className="mt-3 border-l-2 border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
              Exactly what a respondent sees.
            </p>
            {/* The SAME component the public page renders, in preview mode */}
            <div className="mt-4 rounded-xl bg-slate-50 p-3">
              <RespondentForm form={form} mode="preview" />
            </div>
          </section>

          <section id="panel-settings" className={panelCard}>
            <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Settings
            </p>
            <SettingsPanel
              settings={form.settings}
              formType={form.type}
              canDelete={isPersisted}
              onSettingsChange={updateSettings}
              onTypeChange={(type: FormType) =>
                change((prev) => ({ ...prev, type }))
              }
              onDelete={() => setIsDeleteOpen(true)}
            />
          </section>
        </aside>
      </div>

      <DeleteFormDialog
        form={isDeleteOpen ? form : null}
        onClose={() => setIsDeleteOpen(false)}
        onDeleted={() => router.replace("/forms")}
      />

      <ConfirmDialog
        open={pendingDelete !== undefined}
        title="Delete this question?"
        description={
          <>
            &ldquo;{pendingDelete?.label.trim()}&rdquo; and its settings will be
            removed from the form.
          </>
        }
        confirmLabel="Delete question"
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => {
          if (pendingDeleteId) removeQuestion(pendingDeleteId);
          setPendingDeleteId(null);
        }}
      />
    </main>
  );
}
