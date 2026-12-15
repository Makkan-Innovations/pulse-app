import type { ReactNode } from "react";

const tones = {
  success: "bg-green-100 text-green-600",
  closed: "bg-amber-50 text-amber-600",
  neutral: "bg-slate-100 text-slate-500",
} as const;

/**
 * The one layout every non-question state of a form uses (submitted,
 * already responded, closed, not found), so they read as part of the same
 * form experience rather than separate screens.
 */
export function FormStateScreen({
  icon,
  tone,
  title,
  children,
  status = false,
}: {
  icon: ReactNode;
  tone: keyof typeof tones;
  title: string;
  children?: ReactNode;
  /** Announce the screen when it replaces the form (role="status"). */
  status?: boolean;
}) {
  return (
    <section
      role={status ? "status" : undefined}
      className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-14 text-center sm:py-20"
    >
      <span className={`flex h-18 w-18 items-center justify-center rounded-3xl ${tones[tone]}`}>
        {icon}
      </span>
      <h1 className="break-words text-[26px] font-semibold tracking-tight text-slate-900 sm:text-[32px]">
        {title}
      </h1>
      {children}
    </section>
  );
}
