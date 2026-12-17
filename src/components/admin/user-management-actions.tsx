"use client";

import { useState } from "react";

import { ROLES, ROLE_INFO, UserRoleBadge } from "@/components/admin/user-role-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiError } from "@/lib/api-client";
import { updateUserRole } from "@/lib/admin-api";
import type { User, UserRole } from "@/types/auth";

/**
 * Change one person's role. Your own role is shown but locked, so an admin
 * cannot remove their own access by accident.
 */
export function UserRoleControl({
  user,
  isSelf,
  onChanged,
  onError,
}: {
  user: User;
  isSelf: boolean;
  onChanged: (user: User) => void;
  onError: (message: string) => void;
}) {
  const [isSaving, setIsSaving] = useState(false);
  const [pendingRole, setPendingRole] = useState<UserRole | null>(null);

  if (isSelf) {
    return (
      <span className="flex flex-wrap items-center gap-2">
        <UserRoleBadge role={user.role} />
        <span className="text-xs text-slate-500">You</span>
      </span>
    );
  }

  async function confirmChange() {
    if (!pendingRole) return;
    const role = pendingRole;
    setIsSaving(true);
    try {
      onChanged(await updateUserRole(user.id, role));
      setPendingRole(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        onError("Could not reach the server. The role was not changed.");
      } else if (err instanceof ApiError && err.status === 400) {
        onError(err.details[0] ?? "Choose a valid role and try again.");
      } else if (err instanceof ApiError && err.status === 401) {
        onError("Your session has expired. Sign in again before changing a role.");
      } else if (err instanceof ApiError && err.status === 403) {
        onError("Only admins can change roles.");
      } else if (err instanceof ApiError && err.status === 404) {
        onError("This user could not be found. Refresh the list and try again.");
      } else {
        onError(`Could not change ${user.name}'s role. Please try again.`);
      }
      setPendingRole(null);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <>
      <select
        value={user.role}
        disabled={isSaving}
        onChange={(e) => setPendingRole(e.target.value as UserRole)}
        aria-label={`Role for ${user.name}`}
        className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm font-semibold text-slate-800 outline-none focus:border-[#050d63] disabled:opacity-60"
      >
        {ROLES.map((role) => (
          <option key={role} value={role}>
            {ROLE_INFO[role].label}
          </option>
        ))}
      </select>
      <Dialog
        open={pendingRole !== null}
        onOpenChange={(open) => {
          if (!open && !isSaving) setPendingRole(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Make {user.name} a {ROLE_INFO[pendingRole ?? user.role].label}?
            </DialogTitle>
            <DialogDescription>
              {ROLE_INFO[pendingRole ?? user.role].description}. This change takes effect immediately.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={() => setPendingRole(null)}
            >
              Cancel
            </Button>
            <Button type="button" disabled={isSaving} onClick={confirmChange}>
              {isSaving ? "Updating role…" : "Confirm role change"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
