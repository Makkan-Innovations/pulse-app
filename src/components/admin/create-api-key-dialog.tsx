"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Check, Copy } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCopy } from "@/hooks/use-copy";
import { createApiKey } from "@/lib/admin-api";
import type { ApiKey, DataSource, Project } from "@/types/admin";

const primaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#050d63] px-4 text-sm font-semibold text-white hover:bg-[#0a1580] disabled:opacity-60";
const secondaryButton =
  "inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50";

/**
 * Create a key, then show its secret ONCE.
 * The secret only ever lives in this dialog's state: the list gets the key
 * without it, and closing the dialog throws it away. That is what makes
 * "shown once" true — there is nowhere left to show it from.
 */
export function CreateApiKeyDialog({
  project,
  source,
  open,
  onOpenChange,
  onCreated,
}: {
  project: Project;
  source: DataSource;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (key: ApiKey) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  const { copy, status: copyStatus } = useCopy();

  function handleOpenChange(next: boolean) {
    if (!next) {
      setName("");
      setError(null);
      setSecret(null); // gone for good
    }
    onOpenChange(next);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Give the key a name, so you know later what uses it.");
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      const { secret: newSecret, ...key } = await createApiKey(project.id, name.trim(), source);
      setSecret(newSecret);
      onCreated(key); // the list never sees the secret
    } catch {
      setError("Could not create the key. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      // While the secret is on screen, only our "I've saved it" button
      // closes the dialog: Escape or a stray click outside must not lose it.
      disablePointerDismissal={Boolean(secret)}
      onOpenChange={(next) => {
        if (!next && secret) return;
        handleOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md" showCloseButton={!secret}>
        {secret ? (
          <>
            <DialogHeader>
              <DialogTitle>Copy your new key now</DialogTitle>
              <DialogDescription>
                For {project.name}. Store it somewhere safe, such as your
                app&apos;s environment variables.
              </DialogDescription>
            </DialogHeader>

            <p className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              This is the only time the full key is shown. If you lose it,
              revoke it and create a new one.
            </p>

            <div className="flex gap-2">
              <input
                readOnly
                value={secret}
                aria-label="New API key"
                onFocus={(e) => e.currentTarget.select()}
                className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs text-slate-900 outline-none focus:border-[#050d63]"
              />
              <button type="button" className={primaryButton} onClick={() => copy(secret)}>
                {copyStatus === "copied" ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                {copyStatus === "copied" ? "Copied" : "Copy"}
              </button>
            </div>
            <p role="status" className="min-h-4 text-xs text-red-600">
              {copyStatus === "failed" && "Could not copy automatically — click the key, then press Ctrl+C."}
            </p>

            <DialogFooter>
              <button type="button" className={secondaryButton} onClick={() => handleOpenChange(false)}>
                I&apos;ve saved it
              </button>
            </DialogFooter>
          </>
        ) : (
          <form noValidate onSubmit={handleSubmit} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>New API key</DialogTitle>
              <DialogDescription>
                For {project.name}. Anything holding this key can call the
                Pulse API as this project.
              </DialogDescription>
            </DialogHeader>

            <label className="grid gap-1.5 text-sm font-medium text-slate-800">
              Key name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Production server"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "api-key-name-error" : undefined}
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-[#050d63] aria-invalid:border-red-400"
              />
            </label>
            {error && (
              <p id="api-key-name-error" role="alert" className="-mt-2 text-sm text-red-600">
                {error}
              </p>
            )}

            <DialogFooter>
              <button type="button" className={secondaryButton} onClick={() => handleOpenChange(false)}>
                Cancel
              </button>
              <button type="submit" className={primaryButton} disabled={isSaving}>
                {isSaving ? "Creating…" : "Create key"}
              </button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
