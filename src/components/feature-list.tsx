import { TierDot } from "@/components/tier";
import { BAND_LABEL, TIER_LABEL } from "@/lib/engine";
import type { MatchedFeature } from "@/lib/engine/types";

export function FeatureList({
  features,
  selectedId,
  onSelect,
}: {
  features: MatchedFeature[];
  selectedId: number | null;
  onSelect: (f: MatchedFeature) => void;
}) {
  return (
    <ol
      className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border"
      aria-label="Ranked recorded features"
    >
      {features.map((f, i) => {
        const active = selectedId === f.objectid;
        return (
          <li key={f.objectid}>
            <button
              type="button"
              onClick={() => onSelect(f)}
              aria-pressed={active}
              className={`flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-secondary/70 ${active ? "bg-secondary" : "bg-card/60"}`}
            >
              <span className="w-5 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
              <TierDot tier={f.tier} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{f.ftr_type}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {TIER_LABEL[f.tier]} · {BAND_LABEL[f.band]} · {f.topo_name} {f.topo_date}
                </span>
              </span>
              <span className="shrink-0 font-display text-base tabular-nums">{Math.round(f.distanceM)} m</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
