"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AppSidebar } from "@/components/app-sidebar";
import { useAuth } from "@/components/auth-provider";
import { AppShellSkeleton } from "@/components/shared/loading-state";

export default function AppLayout({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const role = user?.role?.toLowerCase();
  const isRespondent = role === "respondent";
  const respondentForbiddenRoute =
    pathname === "/results" ||
    pathname.startsWith("/admin") ||
    pathname === "/forms/new" ||
    pathname.startsWith("/forms/new/") ||
    pathname === "/question-test" ||
    /^\/forms\/[^/]+\/results(?:\/|$)/.test(pathname);
  const forbiddenRoute =
    (isRespondent && respondentForbiddenRoute) ||
    (pathname.startsWith("/admin") && role !== "admin");

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/signin");
    }
  }, [user, isLoading, router]);

  useEffect(() => {
    if (!isLoading && user && forbiddenRoute) router.replace("/forms");
  }, [forbiddenRoute, isLoading, router, user]);

  if (isLoading || !user || forbiddenRoute) {
    return <AppShellSkeleton />;
  }

  return (
    // Column on mobile (top bar above content), row on desktop (sidebar beside it)
    <div className="flex min-h-screen flex-col md:flex-row">
      <AppSidebar />
      <div className="min-w-0 flex-1 bg-slate-50">{children}</div>
    </div>
  );
}
