import { Frown, Meh, Smile } from "lucide-react";

import type { Sentiment } from "@/types/insights";

export const SENTIMENT_META: Record<
  Sentiment,
  { label: string; Icon: typeof Smile; badge: string; bar: string }
> = {
  // Text colours are the -800 shades: well above 4.5:1 on their -50 backgrounds
  positive: { label: "Positive", Icon: Smile, badge: "bg-green-50 text-green-800 ring-green-200", bar: "bg-green-600" },
  neutral: { label: "Neutral", Icon: Meh, badge: "bg-slate-100 text-slate-700 ring-slate-200", bar: "bg-slate-400" },
  negative: { label: "Negative", Icon: Frown, badge: "bg-red-50 text-red-800 ring-red-200", bar: "bg-red-600" },
};

/**
 * The AI's read on one answer. Always shows the word as well as the
 * colour and icon, so it works for colour-blind and screen-reader users.
 */
export function SentimentBadge({ sentiment }: { sentiment: Sentiment }) {
  const { label, Icon, badge } = SENTIMENT_META[sentiment];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${badge}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="sr-only">Sentiment: </span>
      {label}
    </span>
  );
}
