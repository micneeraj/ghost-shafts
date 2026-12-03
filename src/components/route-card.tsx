"use client";

import { Card } from "@/components/ui/card";
import { FeatureList } from "@/components/feature-list";
import { TierDot } from "@/components/tier";
import { ZeroResult } from "@/components/ui-states";
import { useTopoSheet } from "@/lib/client/topo-sheet";
import { MINE_RECORD_HTML } from "@/lib/usgs/urls";
import { compactTierLine, proximityLine, statLine, tierPart } from "@/lib/engine";
import type { RouteSummary } from "@/lib/engine";
import type { MatchedFeature, Route } from "@/lib/engine/types";
import type { Tier } from "@/lib/engine/types";

/**
 * One route card on Compare: the stat line as the largest text, the provenance
 * line for the nearest tier-1 record, a compact tier breakdown, the ranked
 * feature list and the evidence actions.
 */
export function RouteCard({
  route,
  summary,
  matches,
  color,
  selectedId,
  onSelect,
}: {
  route: Route;
  summary: RouteSummary;
  matches: MatchedFeature[];
  color: string;
  selectedId: number | null;
  onSelect: (f: MatchedFeature) => void;
}) {
  const tier1 = matches.filter((m) => m.tier === 1);
  const nearestTier1 = tier1[0] ?? null;
  const sheet = useTopoSheet(nearestTier1);
  const tiers = compactTierLine(summary);

  return (
    <Card className="print-card gap-4 border-border bg-card/90 p-5 ring-0">
      <p className="flex items-center gap-2 font-display text-base leading-snug">
        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden="true" />
        <span className="truncate">{route.name}</span>
      </p>

      {/* The decision numbers, largest text on the card. */}
      <p className="font-display text-3xl leading-tight tabular-nums" data-testid={`stat-${route.id}`}>
        {statLine(summary)}
      </p>

      {nearestTier1 && (
        <p className="text-sm text-muted-foreground" data-testid={`proximity-${route.id}`}>
          {proximityLine(nearestTier1)}
        </p>
      )}

      {tiers && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-foreground/90">
          {([1, 2, 3, 4] as Tier[]).map((t) =>
            summary.counts[t] > 0 ? (
              <span key={t} className="inline-flex items-center gap-1.5">
                <TierDot tier={t} />
                {tierPart(t, summary.counts[t])}
              </span>
            ) : null,
          )}
        </p>
      )}

      {matches.length === 0 ? (
        <ZeroResult routeName={route.name} />
      ) : (
        <FeatureList features={matches} selectedId={selectedId} onSelect={onSelect} />
      )}

      {nearestTier1 && (
        <div className="flex flex-col gap-2 text-sm">
          <a
            className="rounded-md border border-border px-3 py-2 text-center hover:bg-secondary"
            href={MINE_RECORD_HTML(nearestTier1.objectid)}
            target="_blank"
            rel="noopener noreferrer"
          >
            View USGS record {nearestTier1.objectid}
          </a>
          {sheet.state === "found" && (
            <a
              className="rounded-md border border-border px-3 py-2 text-center hover:bg-secondary"
              href={sheet.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open {nearestTier1.topo_date} map
              <span className="block text-xs text-muted-foreground">{sheet.title}</span>
            </a>
          )}
          {sheet.state === "none" && (
            <p className="text-xs text-muted-foreground">
              Scanned sheet not matched in the USGS index. Use the source record above.
            </p>
          )}
          {sheet.state === "error" && (
            <p className="text-xs text-muted-foreground">
              Sheet lookup did not respond. The source record link still works.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
