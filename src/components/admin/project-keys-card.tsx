"use client";

import { useState } from "react";
import { KeyRound, Plus } from "lucide-react";

import { CreateApiKeyDialog } from "@/components/admin/create-api-key-dialog";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { revokeApiKey } from "@/lib/admin-api";
import type { ApiKey, DataSource, Project } from "@/types/admin";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** One project and its API keys. */
export function ProjectKeysCard({
  project,
  keys,
  source,
  onKeysChange,
}: {
  project: Project;
  keys: ApiKey[];
  source: DataSource;
  onKeysChange: (keys: ApiKey[]) => void;
}) {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The key waiting for "Revoke …?" to be answered
  const [keyToRevoke, setKeyToRevoke] = useState<ApiKey | null>(null);

  // Active keys first, newest first within each group
  const sorted = [...keys].sort(
    (a, b) =>
      Number(Boolean(a.revoked_at)) - Number(Boolean(b.revoked_at)) ||
      b.created_at.localeCompare(a.created_at),
  );

  async function handleRevoke(key: ApiKey) {
    setError(null);
    setRevokingId(key.id);
    try {
      await revokeApiKey(project.id, key.id, source);
      onKeysChange(
        keys.map((k) =>
          k.id === key.id ? { ...k, revoked_at: new Date().toISOString() } : k,
        ),
      );
    } catch {
      setError(`Could not revoke "${key.name}". Please try again.`);
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <section
      aria-labelledby={`project-${project.id}`}
      className="rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id={`project-${project.id}`} className="font-semibold text-slate-900">
            {project.name}
          </h2>
          <p className="text-xs text-slate-500">Created {formatDate(project.created_at)}</p>
        </div>
        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New key
        </button>
      </div>

      {error && (
        <p role="alert" className="mx-5 mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {sorted.length === 0 ? (
        <p className="flex items-center gap-2 p-5 text-sm text-slate-500">
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          No keys yet. Create one to let an app call the Pulse API.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {sorted.map((key) => {
            const isRevoked = Boolean(key.revoked_at);
            return (
              <li key={key.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className={`font-medium ${isRevoked ? "text-slate-400 line-through" : "text-slate-900"}`}>
                    {key.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {/* Only the prefix exists after creation */}
                    <code className="font-mono">{key.prefix}…</code> · created{" "}
                    {formatDate(key.created_at)}
                    {isRevoked && ` · revoked ${formatDate(key.revoked_at!)}`}
                  </p>
                </div>

                {isRevoked ? (
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500">
                    Revoked
                  </span>
                ) : (
                  <>
                    <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700">
                      Active
                    </span>
                    <button
                      type="button"
                      onClick={() => setKeyToRevoke(key)}
                      disabled={revokingId === key.id}
                      aria-label={`Revoke key ${key.name}`}
                      className="text-sm font-semibold text-red-600 hover:underline disabled:opacity-60"
                    >
                      {revokingId === key.id ? "Revoking…" : "Revoke"}
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <CreateApiKeyDialog
        project={project}
        source={source}
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onCreated={(key) => onKeysChange([...keys, key])}
      />

      <ConfirmDialog
        open={keyToRevoke !== null}
        title={`Revoke "${keyToRevoke?.name ?? ""}"?`}
        description="Anything still using it will stop working straight away. This cannot be undone."
        confirmLabel="Revoke key"
        onCancel={() => setKeyToRevoke(null)}
        onConfirm={() => {
          if (keyToRevoke) handleRevoke(keyToRevoke);
          setKeyToRevoke(null);
        }}
      />
    </section>
  );
}
