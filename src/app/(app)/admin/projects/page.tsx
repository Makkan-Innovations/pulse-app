"use client";

import { useEffect, useState, type FormEvent } from "react";
import { FlaskConical } from "lucide-react";

import { ProjectKeysCard } from "@/components/admin/project-keys-card";
import { FormsTableSkeleton } from "@/components/shared/loading-state";
import { createProject, listProjectsWithKeys } from "@/lib/admin-api";
import type { ApiKey, DataSource, Project } from "@/types/admin";

type ProjectWithKeys = Project & { keys: ApiKey[] };

/** /admin/projects — apps that call the Pulse API, and their keys. */
export default function AdminProjectsPage() {
  const [projects, setProjects] = useState<ProjectWithKeys[]>([]);
  const [source, setSource] = useState<DataSource>("api");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const [newName, setNewName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    listProjectsWithKeys()
      .then((result) => {
        if (cancelled) return;
        setProjects(result.projects);
        setSource(result.source);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Could not load projects.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  function retry() {
    setLoadError(null);
    setIsLoading(true);
    setAttempt((n) => n + 1);
  }

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) {
      setCreateError("Give the project a name.");
      return;
    }
    setCreateError(null);
    setIsCreating(true);
    try {
      const project = await createProject(name, source);
      setProjects((prev) => [...prev, { ...project, keys: [] }]);
      setNewName("");
    } catch {
      setCreateError("Could not create the project. Please try again.");
    } finally {
      setIsCreating(false);
    }
  }

  function setKeys(projectId: string, keys: ApiKey[]) {
    setProjects((prev) => prev.map((p) => (p.id === projectId ? { ...p, keys } : p)));
  }

  return (
    <div className="space-y-5">
      <p className="max-w-2xl text-sm text-slate-500">
        A project is an app or script that calls the Pulse API. Give each one
        its own key, so you can revoke one without breaking the others.
      </p>

      {source === "preview" && !isLoading && (
        <div role="note" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            <b className="font-semibold">Preview.</b> The server does not have
            projects and API keys yet (backend tickets BE1-11 and BE1-12).
            What you create here is stored only in this browser, and these
            keys will not work against the API.
          </p>
        </div>
      )}

      {isLoading && <FormsTableSkeleton rows={3} />}

      {loadError && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
          <button type="button" onClick={retry} className="font-semibold underline underline-offset-2">
            Try again
          </button>
        </div>
      )}

      {!isLoading && !loadError && (
        <>
          <form noValidate onSubmit={handleCreate} className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="flex-1 sm:max-w-sm">
              <label htmlFor="new-project-name" className="sr-only">
                New project name
              </label>
              <input
                id="new-project-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="New project name, e.g. HR dashboard"
                aria-invalid={Boolean(createError)}
                aria-describedby={createError ? "new-project-error" : undefined}
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 outline-none focus:border-[#050d63] aria-invalid:border-red-400"
              />
              {createError && (
                <p id="new-project-error" role="alert" className="mt-1 text-sm text-red-600">
                  {createError}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white hover:bg-[#0a1580] disabled:opacity-60"
            >
              {isCreating ? "Creating…" : "Create project"}
            </button>
          </form>

          {projects.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-500">
              No projects yet. Create one above.
            </p>
          ) : (
            <div className="space-y-4">
              {projects.map((project) => (
                <ProjectKeysCard
                  key={project.id}
                  project={project}
                  keys={project.keys}
                  source={source}
                  onKeysChange={(keys) => setKeys(project.id, keys)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
