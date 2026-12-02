import { Card } from "@/components/ui/card";
import { TierDot, TIER_COLOR } from "@/components/tier";
import type { RouteSummary } from "@/lib/engine";
import { TIER_LABEL, NO_FEATURES_TEXT } from "@/lib/engine";
import type { Tier } from "@/lib/engine/types";

export function RouteSummaryCard({ summary, color }: { summary: RouteSummary; color: string }) {
  return (
    <Card className="print-card gap-3 border-border bg-card/90 p-4 ring-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-display text-base leading-snug">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden="true" />
            <span className="truncate">{summary.routeName}</span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">{summary.lengthKm.toFixed(2)} km</p>
        </div>
      </div>
      <dl className="grid grid-cols-4 gap-2 text-center">
        {([1, 2, 3, 4] as Tier[]).map((t) => (
          <div key={t} className="rounded-lg bg-background/60 px-1 py-2" title={TIER_LABEL[t]}>
            <dd className="font-display text-xl tabular-nums" style={{ color: TIER_COLOR[t] }}>
              {summary.counts[t]}
            </dd>
            <dt className="mt-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
              <span className="sr-only">{TIER_LABEL[t]}</span>
              <span aria-hidden="true">T{t}</span>
            </dt>
          </div>
        ))}
      </dl>
      <p className="text-sm leading-relaxed text-foreground/90">
        {summary.total === 0 ? NO_FEATURES_TEXT : summary.text}
      </p>
      {summary.nearestTier1M !== null && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <TierDot tier={1} /> Nearest shaft record: {Math.round(summary.nearestTier1M)} m
        </p>
      )}
    </Card>
  );
}
