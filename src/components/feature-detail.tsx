"use client";

import { useEffect, useState } from "react";
import { MINE_RECORD_HTML } from "@/lib/usgs/urls";
import { traceSentence, BAND_LABEL, TIER_LABEL } from "@/lib/engine";
import type { MatchedFeature } from "@/lib/engine/types";
import { TierDot } from "@/components/tier";

type Sheet =
  | { state: "loading" }
  | { state: "found"; url: string; title: string }
  | { state: "none"; reason: string }
  | { state: "error" };

/** Looks up the scanned USGS sheet for one record. Shows the source record link regardless. */
export function useTopoSheet(feat: MatchedFeature | null): Sheet {
  const [result, setResult] = useState<{ id: number; sheet: Sheet } | null>(null);
  useEffect(() => {
    if (!feat) return;
    const id = feat.objectid;
    const ctrl = new AbortController();
    const q = new URLSearchParams({
      lon: String(feat.lon),
      lat: String(feat.lat),
      topo_name: feat.topo_name,
      topo_date: String(feat.topo_date),
      topo_scale: feat.topo_scale,
      scanid: feat.scanid == null ? "" : String(feat.scanid),
    });
    fetch(`/api/topo-lookup?${q}`, { signal: ctrl.signal })
      .then(async (r) => {
        const j = await r.json();
        if (ctrl.signal.aborted) return;
        if (!r.ok) setResult({ id, sheet: { state: "error" } });
        else if (j.found) setResult({ id, sheet: { state: "found", url: j.url, title: j.title } });
        else setResult({ id, sheet: { state: "none", reason: j.reason ?? "No matching sheet." } });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setResult({ id, sheet: { state: "error" } });
      });
    return () => ctrl.abort();
  }, [feat]);
  if (!feat || !result || result.id !== feat.objectid) return { state: "loading" };
  return result.sheet;
}

export function FeatureDetail({ feature, satelliteOn }: { feature: MatchedFeature; satelliteOn?: boolean }) {
  const sheet = useTopoSheet(feature);
  const rows: [string, string | number | null][] = [
    ["Feature type", feature.ftr_type],
    ["Distance to recorded point", `${Math.round(feature.distanceM)} m (${BAND_LABEL[feature.band]})`],
    ["Map", feature.topo_name],
    ["Map date", feature.topo_date],
    ["Map scale", `1:${feature.topo_scale}`],
    ["objectid", feature.objectid],
    ["gda_id", feature.gda_id],
    ["County / State", [feature.county, feature.state].filter(Boolean).join(", ") || null],
  ];
  return (
    <article className="print-card rounded-xl border border-border bg-card p-4" aria-labelledby="feature-title">
      <div className="flex items-center gap-2">
        <TierDot tier={feature.tier} />
        <p className="text-xs uppercase tracking-wider text-muted-foreground">{TIER_LABEL[feature.tier]}</p>
      </div>
      <h3 id="feature-title" className="mt-2 font-display text-lg leading-snug">
        {traceSentence(feature)}
      </h3>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-right font-medium tabular-nums">{v ?? "—"}</dd>
          </div>
        ))}
      </dl>
      {feature.ftr_name && <p className="mt-3 text-sm text-muted-foreground">Name on map: {feature.ftr_name}</p>}
      <div className="mt-4 flex flex-col gap-2 text-sm">
        <a
          className="rounded-md border border-border px-3 py-2 text-center hover:bg-secondary"
          href={MINE_RECORD_HTML(feature.objectid)}
          target="_blank"
          rel="noopener noreferrer"
        >
          View USGS source record ↗
        </a>
        {sheet.state === "loading" && (
          <p className="text-xs text-muted-foreground">Looking up the scanned map sheet…</p>
        )}
        {sheet.state === "found" && (
          <a
            className="rounded-md bg-primary px-3 py-2 text-center font-medium text-primary-foreground hover:opacity-90"
            href={sheet.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open original map ↗ <span className="block text-xs font-normal opacity-70">{sheet.title}</span>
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
      {satelliteOn && (
        <p className="mt-3 text-xs text-muted-foreground">Satellite view (context only, not verification)</p>
      )}
    </article>
  );
}
