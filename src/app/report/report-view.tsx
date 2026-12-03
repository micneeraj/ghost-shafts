"use client";

import { useEffect, useState } from "react";
import { useRoutes } from "@/components/providers/routes-provider";
import { MapSurface } from "@/components/map/map-surface";
import { RouteSummaryCard } from "@/components/route-summary-card";
import { EmptyRoutes, ErrorBlock, LoadingBlock, ZeroResult } from "@/components/ui-states";
import { TierDot } from "@/components/tier";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { decodeRoutes, readPayloadFromHash } from "@/lib/client/share";
import { useMatches, routesBBox } from "@/lib/client/use-matches";
import { ROUTE_HEX, TIER_HEX, TIER_RADIUS } from "@/lib/client/colors";
import {
  BAND_LABEL,
  TIER_LABEL,
  comparisonHeadline,
  sameStartFinish,
  summarizeRoute,
  traceSentence,
  METHOD_RULE,
  type HeadlineFeature,
  type RouteSide,
} from "@/lib/engine";
import { MINE_RECORD_HTML } from "@/lib/usgs/urls";
import Link from "next/link";
import type { Route } from "@/lib/engine/types";

export function ReportView() {
  const { routes, ready, setRoutes } = useRoutes();
  const [fromLink, setFromLink] = useState<Route[] | null>(null);
  const [linkBroken, setLinkBroken] = useState(false);
  const [hashChecked, setHashChecked] = useState(false);
  const [copied, setCopied] = useState(false);

  /* Reading the share link is an external-system read, so it must run after mount. */
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const payload = readPayloadFromHash(window.location.hash);
    if (payload) {
      const decoded = decodeRoutes(payload);
      if (decoded && decoded.length) {
        setFromLink(decoded);
        setRoutes(decoded);
      } else {
        setLinkBroken(true);
      }
    }
    setHashChecked(true);
  }, [setRoutes]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const active = fromLink ?? routes;
  const { state, retry } = useMatches(hashChecked && ready ? active : []);

  if (!ready || !hashChecked)
    return (
      <div className="mx-auto max-w-6xl px-5 py-10">
        <LoadingBlock label="Opening report…" />
      </div>
    );

  if (active.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16">
        <p className="font-display text-2xl">No route in this report</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {linkBroken
            ? "This share link could not be read. Ask for a new link."
            : "Create a report from the Route Check page."}
        </p>
        <div className="mt-6">
          <EmptyRoutes />
        </div>
      </div>
    );
  }

  const bb = routesBBox(active);
  const fetchedAt = state.status === "ok" ? new Date(state.fetchedAt).toLocaleString() : null;

  // The comparison headline, rebuilt from the re-queried engine output.
  let headline: { headline: string; support: string } | null = null;
  if (state.status === "ok" && active.length >= 2) {
    const side = (r: Route): RouteSide => {
      const matches = state.byRoute[r.id] ?? [];
      const tier1 = matches.filter((m) => m.tier === 1);
      const nearest = tier1[0] ?? null;
      const hf: HeadlineFeature | null = nearest
        ? {
            objectid: nearest.objectid,
            ftr_type: nearest.ftr_type,
            topo_name: nearest.topo_name,
            topo_date: nearest.topo_date,
            topo_scale: nearest.topo_scale,
            distanceM: nearest.distanceM,
          }
        : null;
      return {
        name: r.name,
        lengthKm: summarizeRoute(r, matches).lengthKm,
        total: matches.length,
        tier1Count: tier1.length,
        nearest: hf,
      };
    };
    const [a, b] = active.slice(0, 2);
    headline = comparisonHeadline({ sameEnds: sameStartFinish(a, b).same, a: side(a), b: side(b) });
  }

  async function copyLink() {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard API unavailable: copy from a temporary, selected textarea.
      const ta = document.createElement("textarea");
      ta.value = url;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (ok) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Shareable report</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={copyLink} data-testid="copy-link">
            {copied ? "Link copied" : "Copy link"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            Print / Save PDF
          </Button>
          <Link
            href="/check"
            className="inline-flex h-8 items-center rounded-md border border-border px-3 text-sm hover:bg-secondary"
          >
            Open in Route Check
          </Link>
        </div>
      </div>
      <p className="no-print mt-1 text-xs text-muted-foreground">
        The link holds the routes in the URL itself. PDF uses your browser’s print dialog: choose “Save as PDF”.
      </p>

      <h1 className="font-display mt-4 text-3xl sm:text-4xl">
        {active.map((r) => r.name.split("·")[0].trim()).join(" vs ")}
      </h1>
      {headline && (
        <div className="print-card mt-3 rounded-xl border border-border bg-card/80 p-5">
          <p className="font-display text-xl leading-snug" data-testid="report-headline">
            {headline.headline}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{headline.support}</p>
        </div>
      )}
      <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
        {active.map((r) => r.name).join(" · ")}. Recorded USGS map features within 50 m. Distance is to the recorded map
        point. Condition today is unknown.
      </p>

      <section className="mt-6 grid gap-6 md:grid-cols-[1.2fr_1fr]">
        <div>
          <MapSurface
            ariaLabel="Report map of routes and recorded features"
            className="h-[360px]"
            basemap="map"
            lines={active.map((r, i) => ({
              id: r.id,
              color: ROUTE_HEX[i % ROUTE_HEX.length],
              width: 4,
              parts: r.segments.map((s) => s.coords),
            }))}
            points={
              state.status === "ok"
                ? Object.values(state.byRoute)
                    .flat()
                    .filter((m, i, a) => a.findIndex((x) => x.objectid === m.objectid) === i)
                    .map((m) => ({
                      id: m.objectid,
                      lon: m.lon,
                      lat: m.lat,
                      color: TIER_HEX[m.tier],
                      radius: TIER_RADIUS[m.tier],
                    }))
                : []
            }
            fitKey={bb ? bb.join(",") : "none"}
            fitBounds={bb}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            Map snapshot. Points are recorded map positions; positional accuracy of old maps can be tens of metres.
          </p>
        </div>
        <div className="space-y-4">
          {state.status === "loading" && <LoadingBlock />}
          {state.status === "error" && <ErrorBlock message={state.message} onRetry={retry} />}
          {state.status === "ok" &&
            active.map((r, i) => (
              <RouteSummaryCard
                key={r.id}
                summary={summarizeRoute(r, state.byRoute[r.id] ?? [])}
                color={ROUTE_HEX[i % ROUTE_HEX.length]}
              />
            ))}
        </div>
      </section>

      {state.status === "ok" &&
        active.map((r) => {
          const list = state.byRoute[r.id] ?? [];
          return (
            <section key={r.id} className="mt-10 print-card" aria-labelledby={`rank-${r.id}`}>
              <h2 id={`rank-${r.id}`} className="font-display text-xl">
                Ranked features · {r.name}
              </h2>
              {list.length === 0 ? (
                <div className="mt-3">
                  <ZeroResult routeName={r.name} />
                </div>
              ) : (
                <ol className="mt-3 space-y-3">
                  {list.map((f, i) => (
                    <li key={f.objectid} className="rounded-xl border border-border bg-card/70 p-4 print-card">
                      <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
                        <span>#{i + 1}</span>
                        <TierDot tier={f.tier} />
                        <span>{TIER_LABEL[f.tier]}</span>
                        <span>· {BAND_LABEL[f.band]}</span>
                      </div>
                      <p className="mt-2 font-medium">{traceSentence(f)}</p>
                      <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
                        <div>
                          <dt className="text-muted-foreground">Type</dt>
                          <dd>{f.ftr_type}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Map</dt>
                          <dd>
                            {f.topo_name} {f.topo_date}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Scale</dt>
                          <dd>1:{f.topo_scale}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">objectid</dt>
                          <dd className="tabular-nums">{f.objectid}</dd>
                        </div>
                      </dl>
                      <a
                        href={MINE_RECORD_HTML(f.objectid)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-3 inline-block text-sm text-accent underline underline-offset-4"
                      >
                        View USGS source record
                      </a>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })}

      <section className="mt-12 grid gap-4 md:grid-cols-2" aria-labelledby="method-h">
        <Card className="print-card p-5">
          <h2 id="method-h" className="font-display text-lg">
            Method &amp; limits
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            <li>{METHOD_RULE}</li>
            <li>Map positional accuracy: older and smaller-scale maps can be tens of metres off.</li>
            <li>Condition today is unknown. A recorded feature is a map symbol, not a site inspection.</li>
            <li>Official trail data excludes informal paths and quarry swimming spots.</li>
          </ul>
          <Link href="/method" className="no-print mt-3 inline-block text-sm text-accent underline underline-offset-4">
            Full method and sources
          </Link>
        </Card>
        <Card className="print-card p-5">
          <h2 className="font-display text-lg">Data sources</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div>
              <dt className="text-muted-foreground">Data check</dt>
              <dd data-testid="data-check-date">
                {fetchedAt ? `USGS mine data queried ${fetchedAt}` : "USGS query time unavailable."}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Mine features</dt>
              <dd>USGS Mine Symbols (USMin_Symbols FeatureServer/0).</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Scanned maps</dt>
              <dd>USGS Historical Topographic Maps via TNM Access.</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Basemap</dt>
              <dd>Carto dark (OpenStreetMap contributors). Satellite: Esri World Imagery, context only.</dd>
            </div>
          </dl>
        </Card>
      </section>

      <p className="mt-10 border-t border-border/70 pt-6 font-display text-base">Built by Neeraj Kumar</p>
    </div>
  );
}
