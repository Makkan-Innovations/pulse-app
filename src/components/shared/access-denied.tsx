import Link from "next/link";
import { Lock } from "lucide-react";

/** Shown instead of a page the signed-in person's role cannot open. */
export function AccessDenied({
  title = "You don't have access to this page",
  message = "Only admins can open it. If you need access, ask an admin to change your role.",
}: {
  title?: string;
  message?: string;
}) {
  return (
    <main className="flex w-full flex-1 items-center justify-center p-4 sm:p-8">
      <div className="flex max-w-md flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
          <Lock className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-500">{message}</p>
        <Link
          href="/forms"
          className="mt-2 inline-flex h-11 items-center rounded-xl bg-[#050d63] px-5 text-sm font-semibold text-white hover:bg-[#0a1580]"
        >
          Back to forms
        </Link>
      </div>
    </main>
  );
}
