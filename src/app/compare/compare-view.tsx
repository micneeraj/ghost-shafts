"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useRoutes } from "@/components/providers/routes-provider";
import { RouteSummaryCard } from "@/components/route-summary-card";
import { FeatureList } from "@/components/feature-list";
import { EmptyRoutes, ErrorBlock, LoadingBlock, ZeroResult } from "@/components/ui-states";
import { useMatches } from "@/lib/client/use-matches";
import { ROUTE_HEX } from "@/lib/client/colors";
import { describeRouteFindings } from "@/lib/engine/describe";
import { sameStartFinish, summarizeRoute } from "@/lib/engine";

export function CompareView() {
  const { routes, ready } = useRoutes();
  const { state, retry } = useMatches(routes);

  const pair = routes.slice(0, 2);
  const sameEnds = pair.length === 2 ? sameStartFinish(pair[0], pair[1]) : null;

  const data = useMemo(() => {
    if (state.status !== "ok" || pair.length < 2) return null;
    const [a, b] = pair;
    const ma = state.byRoute[a.id] ?? [];
    const mb = state.byRoute[b.id] ?? [];
    const sa = summarizeRoute(a, ma);
    const sb = summarizeRoute(b, mb);
    const fewer = ma.length === mb.length ? null : ma.length < mb.length ? a.name : b.name;
    return { a, b, ma, mb, sa, sb, fewer, diffKm: Math.abs(sa.lengthKm - sb.lengthKm) };
  }, [state, pair]);

  if (!ready)
    return (
      <div className="mx-auto max-w-6xl px-5 py-10">
        <LoadingBlock label="Loading routes…" />
      </div>
    );

  if (routes.length < 2) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-16">
        <p className="font-display text-2xl">Compare needs two routes</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Load the demo, which has two routes that share a start and finish, or add a second GPX on the Route Check
          page.
        </p>
        {routes.length === 0 ? (
          <div className="mt-6">
            <EmptyRoutes />
          </div>
        ) : (
          <Link
            href="/check?demo=1"
            className="mt-6 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Load the Central City demo
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-8">
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Compare</p>
      <h1 className="font-display text-3xl sm:text-4xl">Two routes, same question</h1>

      {sameEnds && (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-accent/50 px-3 py-1 text-sm text-accent">
          {sameEnds.same ? "Same start & finish" : "Different start or finish"}
          <span className="text-xs text-muted-foreground">
            (start {sameEnds.startGapM} m, finish {sameEnds.finishGapM} m apart)
          </span>
        </p>
      )}

      {state.status === "loading" && (
        <div className="mt-8">
          <LoadingBlock />
        </div>
      )}
      {state.status === "error" && (
        <div className="mt-8">
          <ErrorBlock message={state.message} onRetry={retry} />
        </div>
      )}

      {data && (
        <>
          <div className="mt-6 rounded-xl border border-border bg-card/80 p-5 text-sm leading-relaxed">
            <p className="font-display text-base">Difference</p>
            <p className="mt-2">{describeRouteFindings(data.a.name, data.ma)}</p>
            <p>{describeRouteFindings(data.b.name, data.mb)}</p>
            <p className="mt-2 text-muted-foreground">
              {data.fewer
                ? `${data.fewer} has fewer recorded features (${Math.min(data.ma.length, data.mb.length)} vs ${Math.max(data.ma.length, data.mb.length)}).`
                : "Both routes have the same number of recorded features."}{" "}
              Length difference: {data.diffKm.toFixed(2)} km.
            </p>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {[data.a, data.b].map((r, i) => {
              const summary = i === 0 ? data.sa : data.sb;
              const list = i === 0 ? data.ma : data.mb;
              return (
                <section key={r.id} aria-label={r.name} className="space-y-4">
                  <RouteSummaryCard summary={summary} color={ROUTE_HEX[i]} />
                  {list.length === 0 ? (
                    <ZeroResult routeName={r.name} />
                  ) : (
                    <FeatureList features={list} selectedId={null} onSelect={() => {}} />
                  )}
                  <Link
                    href="/check"
                    className="inline-block text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
                  >
                    Open on the map
                  </Link>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
