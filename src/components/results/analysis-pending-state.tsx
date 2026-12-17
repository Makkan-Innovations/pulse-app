/** Shown while the AI is still reading the answers. */
export function AnalysisPendingState() {
  return (
    <div className="flex items-start gap-3">
      {/* Three pulsing dots; still dots for people who turn animation off */}
      <span className="mt-1.5 flex gap-1" aria-hidden="true">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-2 w-2 rounded-full bg-[#050d63] motion-safe:animate-pulse"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
      <div>
        <p className="text-sm font-medium text-slate-900">Analysing responses…</p>
        <p className="mt-0.5 text-sm text-slate-600">
          This can take a minute. The charts and answers below are ready now, and
          sentiment labels will appear on written answers when it finishes.
        </p>
      </div>
    </div>
  );
}
