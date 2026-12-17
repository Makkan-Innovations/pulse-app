"use client";

import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";

import { AdminUsersTable } from "@/components/admin/admin-users-table";
import { InviteUserDialog } from "@/components/admin/invite-user-dialog";
import { useAuth } from "@/components/auth-provider";
import { FormsTableSkeleton } from "@/components/shared/loading-state";
import { listUsers } from "@/lib/admin-api";
import type { User } from "@/types/auth";

/** /admin — everyone with a Pulse account, and their role. */
export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  // Bumping this re-runs the load effect (the "Try again" button)
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listUsers()
      .then((list) => {
        if (!cancelled) setUsers(list);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Could not load the list of people.");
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

  // Swap the changed person into the list (no reload needed)
  function replaceUser(updated: User) {
    setActionError(null);
    setUsers((prev) =>
      prev.map((u) => (u.id === updated.id ? { ...u, ...updated } : u)),
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-2xl text-sm text-slate-500">
          There is no public signup: everyone here was added by an admin.
          Their role decides what they can do.
        </p>
        <button
          type="button"
          onClick={() => setIsInviteOpen(true)}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white hover:bg-[#0a1580]"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Add person
        </button>
      </div>

      {actionError && (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {actionError}
        </p>
      )}

      {isLoading && <FormsTableSkeleton />}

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
          <AdminUsersTable
            users={users}
            currentUserId={me?.id ?? ""}
            onUserChanged={replaceUser}
            onError={setActionError}
          />
          <p className="text-xs text-slate-500">
            {users.length} {users.length === 1 ? "person" : "people"}
          </p>
        </>
      )}

      <InviteUserDialog
        open={isInviteOpen}
        onOpenChange={setIsInviteOpen}
        onCreated={(user) => setUsers((prev) => [user, ...prev])}
      />
    </div>
  );
}
