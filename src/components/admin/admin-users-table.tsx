"use client";

import { UserRoleControl } from "@/components/admin/user-management-actions";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { User } from "@/types/auth";

const headClass = "text-xs font-semibold uppercase tracking-wider text-slate-500";

/** "ACTIVE" / "pending_invite" → "active" / "pending invite" (from GET /users). */
function StatusPill({ status }: { status?: string }) {
  if (!status) return <span className="text-sm text-slate-500">—</span>;
  const value = status.toLowerCase();
  const isActive = value === "active" || value === "enabled";
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold capitalize ${
        isActive ? "bg-green-50 text-green-700" : "bg-slate-100 text-slate-700"
      }`}
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}

function formatJoined(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function AdminUsersTable({
  users,
  currentUserId,
  onUserChanged,
  onError,
}: {
  users: User[];
  currentUserId: string;
  onUserChanged: (user: User) => void;
  onError: (message: string) => void;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <Table>
        <TableHeader className="bg-slate-50">
          <TableRow className="hover:bg-slate-50">
            <TableHead className={`h-12 px-4 sm:px-6 ${headClass}`}>Person</TableHead>
            <TableHead className={headClass}>Role</TableHead>
            <TableHead className={`hidden md:table-cell ${headClass}`}>Status</TableHead>
            <TableHead className={`hidden whitespace-nowrap md:table-cell ${headClass}`}>Forms owned</TableHead>
            <TableHead className={`hidden sm:table-cell ${headClass}`}>Added</TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {users.map((user) => (
            <TableRow key={user.id} className="hover:bg-slate-50">
              <TableCell className="px-4 py-4 sm:px-6">
                <p className="font-semibold text-slate-900">{user.name}</p>
                <p className="text-xs text-slate-500">{user.email}</p>
              </TableCell>
              <TableCell>
                <UserRoleControl
                  user={user}
                  isSelf={user.id === currentUserId}
                  onChanged={onUserChanged}
                  onError={onError}
                />
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <StatusPill status={user.status} />
              </TableCell>
              <TableCell className="hidden text-sm text-slate-700 md:table-cell">
                {user.formsOwned ?? "—"}
              </TableCell>
              <TableCell className="hidden text-sm text-slate-600 sm:table-cell">
                {formatJoined(user.created_at)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
