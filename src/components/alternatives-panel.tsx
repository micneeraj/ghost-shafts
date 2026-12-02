"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { summarizeRoute, type AlternativesResult } from "@/lib/engine";
import type { Route } from "@/lib/engine/types";
import { traceSentence } from "@/lib/engine/wording";

export type AltState =
  | { routeId: string; status: "loading" }
  | { routeId: string; status: "error"; message: string }
  | { routeId: string; status: "done"; result: AlternativesResult };

export function AlternativesPanel({
  route,
  originalKm,
  alt,
  canSearch,
  onFind,
}: {
  route: Route;
  originalKm: number;
  alt: AltState | null;
  canSearch: boolean;
  onFind: () => void;
}) {
  const current = alt && alt.routeId === route.id ? alt : null;
  return (
    <Card className="print-card gap-3 border-border bg-card/90 p-4 ring-0">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-base">Safer alternatives</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Official trails with the same start and finish (within 30 m) and fewer shafts or adits within 50 m.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onFind} disabled={!canSearch || current?.status === "loading"}>
          {current?.status === "loading" ? "Searching…" : "Find alternatives"}
        </Button>
      </div>

      {current?.status === "error" && (
        <p role="alert" className="text-sm text-destructive">
          {current.message}
        </p>
      )}

      {current?.status === "done" && current.result.status === "no-network" && (
        <p className="text-sm text-muted-foreground">{current.result.message}</p>
      )}

      {current?.status === "done" && current.result.status === "ok" && current.result.alternatives.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No alternative on official trails has fewer shafts or adits within 50 m than this route, with the same start
          and finish.
        </p>
      )}

      {current?.status === "done" &&
        current.result.status === "ok" &&
        current.result.alternatives.map((a) => {
          const diff = a.lengthM / 1000 - originalKm;
          const summary = summarizeRoute(a.route, a.features);
          return (
            <div key={a.route.id} className="rounded-lg border border-border bg-background/50 p-3 text-sm">
              <p className="font-medium">
                {a.route.name} · {(a.lengthM / 1000).toFixed(2)} km ({diff >= 0 ? "+" : "−"}
                {Math.abs(diff).toFixed(2)} km)
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Starts {a.startGapM} m and finishes {a.finishGapM} m from the original route&apos;s ends.
              </p>
              <p className="mt-2">{summary.text}</p>
              {a.features
                .filter((f) => f.tier <= 2)
                .map((f) => (
                  <p key={f.objectid} className="mt-1 text-xs text-muted-foreground">
                    {traceSentence(f)}
                  </p>
                ))}
            </div>
          );
        })}
    </Card>
  );
}
