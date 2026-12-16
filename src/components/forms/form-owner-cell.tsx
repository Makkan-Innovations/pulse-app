import type { User } from "@/types/auth";

/**
 * The admin's lookup of user ID → user, built from GET /users.
 * Forms only carry an ownerId, so this is how we get a name and email.
 */
export type OwnerLookup =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; byId: Map<string, User> };

interface FormOwnerCellProps {
  ownerId?: string;
  owners: OwnerLookup;
  /** The signed-in admin's ID, so their own forms read "You". */
  currentUserId?: string;
}

/** Who created a form, shown in the admin's forms table. */
export function FormOwnerCell({ ownerId, owners, currentUserId }: FormOwnerCellProps) {
  if (!ownerId) return <span className="text-slate-400">—</span>;

  if (ownerId === currentUserId) {
    return <span className="font-medium text-slate-900">You</span>;
  }

  if (owners.status === "loading") {
    return (
      <span className="block h-4 w-28 animate-pulse rounded bg-slate-100" aria-label="Loading owner" />
    );
  }

  if (owners.status === "error") {
    return <span className="text-slate-400">Couldn&apos;t load</span>;
  }

  const owner = owners.byId.get(ownerId);
  // The ID is on the form but not in the user list (e.g. the account was removed)
  if (!owner) return <span className="text-slate-400">Unknown user</span>;

  return (
    <div className="min-w-0">
      <p className="truncate font-medium text-slate-900">{owner.name}</p>
      <p className="truncate text-xs text-slate-500">{owner.email}</p>
    </div>
  );
}
