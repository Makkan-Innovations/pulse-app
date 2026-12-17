import type { UserRole } from "@/types/auth";

/** What each role can do, in plain words (shown in the role pickers). */
export const ROLE_INFO: Record<UserRole, { label: string; description: string }> = {
  admin: {
    label: "Admin",
    description: "Everything a creator can do, plus users, projects and API keys",
  },
  creator: {
    label: "Creator",
    description: "Builds forms and reads their results",
  },
  respondent: {
    label: "Respondent",
    description: "Answers forms that need sign-in; cannot build forms",
  },
};

export const ROLES: UserRole[] = ["admin", "creator", "respondent"];

const styles: Record<UserRole, string> = {
  admin: "bg-[#e4e9fd] text-[#050d63]",
  creator: "bg-green-50 text-green-700",
  respondent: "bg-slate-100 text-slate-600",
};

export function UserRoleBadge({ role }: { role: UserRole }) {
  return (
    <span
      className={`inline-flex h-6 items-center rounded-full px-3 text-xs font-semibold ${styles[role]}`}
    >
      {ROLE_INFO[role].label}
    </span>
  );
}
