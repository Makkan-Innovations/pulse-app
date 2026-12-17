"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useAuth } from "@/components/auth-provider";
import { AccessDenied } from "@/components/shared/access-denied";

const tabs = [
  { href: "/admin", label: "Users and roles" },
  { href: "/admin/projects", label: "Projects and API keys" },
];

/**
 * Wraps every /admin page: one admin check for all of them, plus the tabs.
 * The parent (app) layout has already waited for the session, so `user`
 * is loaded here. The API also refuses non-admins (403) — this check is
 * for a clear screen, not for security.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const pathname = usePathname();

  if (user?.role?.toLowerCase() !== "admin") {
    return <AccessDenied />;
  }

  return (
    <main className="w-full flex-1">
      <header className="border-b border-slate-200 bg-white px-4 pt-5 sm:px-8">
        <h1 className="text-2xl font-semibold text-slate-900">Admin</h1>
        <p className="mt-1 text-sm text-slate-500">
          Who can use Pulse, what they can do, and which apps can call its API.
        </p>

        <nav aria-label="Admin sections" className="mt-4 -mb-px flex gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={`shrink-0 border-b-2 px-3 pb-3 text-sm font-semibold transition ${
                  isActive
                    ? "border-[#050d63] text-[#050d63]"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <div className="mx-auto w-full max-w-7xl p-4 sm:p-8">{children}</div>
    </main>
  );
}
