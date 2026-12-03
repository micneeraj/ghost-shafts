import { BAND_LABEL, TIER_LABEL, tierFor } from "@/lib/engine";
import type { DistanceBand, Tier } from "@/lib/engine/types";

export const TIER_COLOR: Record<Tier, string> = {
  1: "var(--tier1)",
  2: "var(--tier2)",
  3: "var(--tier3)",
  4: "var(--tier4)",
};

export function TierDot({ tier, className = "" }: { tier: Tier; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${className}`}
      style={{ background: TIER_COLOR[tier] }}
    />
  );
}

export function TierLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground" aria-label="Feature classification legend">
      {([1, 2, 3, 4] as Tier[]).map((t) => (
        <li key={t} className="flex items-center gap-1.5">
          <TierDot tier={t} />
          {TIER_LABEL[t]}
        </li>
      ))}
    </ul>
  );
}

export function distanceLabel(m: number): string {
  return `${Math.round(m)} m`;
}

export function bandText(b: DistanceBand): string {
  return BAND_LABEL[b];
}

export { tierFor };
