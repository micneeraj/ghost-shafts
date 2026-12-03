"use client";

import { useState, useSyncExternalStore } from "react";
import { GlMap, type Basemap, type GlMapProps, type MapLine, type MapPoint } from "./gl-map";
import { SvgMap } from "./svg-map";
import type { Evidence } from "./evidence";
import { hasWebGL2 } from "@/lib/client/webgl2";

export type MapMode = "probing" | "gl" | "svg";
export type { Evidence, MapLine, MapPoint, Basemap };

export interface MapSurfaceProps extends Omit<GlMapProps, "onPointClick"> {
  onPointClick?: (id: number) => void;
}

// The capability never changes during a page view, so there is nothing to subscribe to.
const noSubscribe = () => () => {};

/**
 * One map component for every page. Renders the MapLibre map when WebGL2 is
 * available and the static SVG fallback otherwise; both consume the same
 * geometry and both draw the evidence line.
 *
 * Hydration-safe: the server snapshot is "probing", so server HTML and the
 * first client render match; the real probe result applies after hydration.
 */
export function MapSurface(props: MapSurfaceProps) {
  const probed = useSyncExternalStore<MapMode>(
    noSubscribe,
    () => (hasWebGL2() ? "gl" : "svg"),
    () => "probing",
  );
  // Set only from GlMap's init-error callback (an event, not an effect).
  const [failed, setFailed] = useState(false);
  const mode: MapMode = failed ? "svg" : probed;

  if (mode === "svg") {
    return (
      <SvgMap
        lines={props.lines}
        points={props.points}
        evidence={props.evidence}
        onPointClick={props.onPointClick}
        className={props.className}
        ariaLabel={props.ariaLabel}
      />
    );
  }

  if (mode === "probing") {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl border border-border bg-card ${props.className ?? ""}`}
        role="status"
        aria-label="Loading map…"
      >
        <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
          Loading map…
        </div>
      </div>
    );
  }

  return (
    <GlMap
      basemap={props.basemap}
      lines={props.lines}
      points={props.points}
      onPointClick={props.onPointClick}
      fitKey={props.fitKey}
      fitBounds={props.fitBounds}
      flyTo={props.flyTo}
      flyKey={props.flyKey}
      drawEnabled={props.drawEnabled}
      onBoxDrawn={props.onBoxDrawn}
      className={props.className}
      ariaLabel={props.ariaLabel}
      evidence={props.evidence}
      onInitError={() => setFailed(true)}
    />
  );
}
