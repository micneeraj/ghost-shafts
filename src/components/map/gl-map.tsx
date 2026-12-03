"use client";

import { useEffect, useRef } from "react";
import {
  config as mlConfig,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  type GeoJSONSource,
  type LngLat,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Evidence } from "./evidence";

// Next bundles MapLibre, so its worker cannot be found next to the bundle. Serve it from /public.
mlConfig.WORKER_URL = "/maplibre-gl-worker.mjs";

export type Basemap = "map" | "satellite";

export interface MapLine {
  id: string;
  color: string;
  /** Each inner array is one continuous segment; segments are never joined. */
  parts: [number, number][][];
  width?: number;
}

export interface MapPoint {
  id: number;
  lon: number;
  lat: number;
  color: string;
  radius: number;
  label?: string;
  selected?: boolean;
}

export interface GlMapProps {
  basemap: Basemap;
  lines: MapLine[];
  points: MapPoint[];
  onPointClick?: (id: number) => void;
  /** Fit to these bounds when the key changes. */
  fitKey: string;
  fitBounds?: [number, number, number, number] | null;
  /** Fly to a point when `flyKey` changes. */
  flyTo?: { lon: number; lat: number; zoom?: number } | null;
  flyKey?: number;
  drawEnabled?: boolean;
  onBoxDrawn?: (bbox: [number, number, number, number]) => void;
  className?: string;
  ariaLabel: string;
  /** Inspectable evidence line: recorded point to nearest route point. */
  evidence?: Evidence | null;
  /** Called when the GL context fails to initialize; the surface falls back to SVG. */
  onInitError?: () => void;
}

const DARK_STYLE = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

const SATELLITE_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    satellite: {
      type: "raster",
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
      tileSize: 256,
      maxzoom: 19,
      attribution: "Satellite imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community. Context only.",
    },
  },
  layers: [{ id: "satellite", type: "raster", source: "satellite" }],
};

const EMPTY_FC = { type: "FeatureCollection" as const, features: [] as GeoJSON.Feature[] };

function lineFC(lines: MapLine[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: lines.map((l) => ({
      type: "Feature",
      properties: { id: l.id, color: l.color, width: l.width ?? 4 },
      geometry: { type: "MultiLineString", coordinates: l.parts },
    })),
  };
}

function pointFC(points: MapPoint[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: points.map((p) => ({
      type: "Feature",
      properties: { id: p.id, color: p.color, radius: p.radius, selected: p.selected ? 1 : 0 },
      geometry: { type: "Point", coordinates: [p.lon, p.lat] },
    })),
  };
}

function evidenceFC(ev: Evidence | null | undefined): GeoJSON.FeatureCollection {
  if (!ev) return EMPTY_FC;
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { kind: "line" },
        geometry: { type: "LineString", coordinates: [ev.point, ev.target] },
      },
      {
        type: "Feature",
        properties: { kind: "point" },
        geometry: { type: "Point", coordinates: ev.point },
      },
    ],
  };
}

export function GlMap(props: GlMapProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const loaded = useRef(false);
  const latest = useRef(props);
  latest.current = props;
  const labelMarkers = useRef<Marker[]>([]);
  const evidenceMarker = useRef<Marker | null>(null);
  const boxStart = useRef<LngLat | null>(null);

  // Keep the canvas in step with its container (layout settles after mount).
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const ro = new ResizeObserver(() => map.current?.resize());
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  // Create the map once.
  useEffect(() => {
    if (!el.current) return;
    const m = (() => {
      try {
        return new MapLibreMap({
          container: el.current,
          style: latest.current.basemap === "satellite" ? SATELLITE_STYLE : DARK_STYLE,
          center: [-105.515, 39.8125],
          zoom: 13,
          attributionControl: { compact: true },
          cooperativeGestures: false,
        });
      } catch {
        // WebGL2 context creation failed: tell the surface to fall back to SVG.
        latest.current.onInitError?.();
        return null;
      }
    })();
    if (!m) return;
    m.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.current = m;

    // A GL error before load means the renderer is unusable in this browser.
    m.on("error", () => {
      if (!loaded.current && map.current === m) {
        try {
          m.remove();
        } catch {
          /* already gone */
        }
        map.current = null;
        latest.current.onInitError?.();
      }
    });

    m.on("load", () => {
      loaded.current = true;
      m.addSource("lines", { type: "geojson", data: EMPTY_FC });
      m.addLayer({
        id: "lines",
        type: "line",
        source: "lines",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "color"], "line-width": ["get", "width"], "line-opacity": 0.95 },
      });
      m.addSource("points", { type: "geojson", data: EMPTY_FC });
      m.addLayer({
        id: "points-halo",
        type: "circle",
        source: "points",
        paint: {
          "circle-radius": ["+", ["get", "radius"], 6],
          "circle-color": ["get", "color"],
          "circle-opacity": 0.18,
        },
      });
      m.addLayer({
        id: "points",
        type: "circle",
        source: "points",
        paint: {
          "circle-radius": ["get", "radius"],
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#0b0d10",
          "circle-stroke-width": ["case", ["==", ["get", "selected"], 1], 3, 1.5],
        },
      });
      m.addSource("evidence", { type: "geojson", data: EMPTY_FC });
      m.addLayer({
        id: "evidence-line",
        type: "line",
        source: "evidence",
        filter: ["==", ["get", "kind"], "line"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#f5b841", "line-width": 2.5, "line-dasharray": [3, 2] },
      });
      m.addLayer({
        id: "evidence-point",
        type: "circle",
        source: "evidence",
        filter: ["==", ["get", "kind"], "point"],
        paint: {
          "circle-radius": 5,
          "circle-color": "#f5b841",
          "circle-stroke-color": "#0b0d10",
          "circle-stroke-width": 1.5,
        },
      });
      m.on("click", "points", (e) => {
        const id = e.features?.[0]?.properties?.id;
        if (id != null) latest.current.onPointClick?.(Number(id));
      });
      m.on("mouseenter", "points", () => (m.getCanvas().style.cursor = "pointer"));
      m.on("mouseleave", "points", () => (m.getCanvas().style.cursor = ""));
      syncData();
      fit();
    });

    return () => {
      labelMarkers.current.forEach((mk) => mk.remove());
      evidenceMarker.current?.remove();
      evidenceMarker.current = null;
      m.remove();
      map.current = null;
      loaded.current = false;
    };
  }, []);

  // Basemap switch. Style change drops custom layers, so re-add them afterwards.
  const currentBasemap = useRef(props.basemap);
  useEffect(() => {
    const m = map.current;
    if (!m || currentBasemap.current === props.basemap) return;
    currentBasemap.current = props.basemap;
    loaded.current = false;
    m.once("style.load", () => {
      loaded.current = true;
      addCustomLayers();
    });
    m.setStyle(props.basemap === "satellite" ? SATELLITE_STYLE : DARK_STYLE);
    // addCustomLayers only touches refs and the latest props, so it is safe to omit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.basemap]);

  function addCustomLayers() {
    const m = map.current;
    if (!m) return;
    if (!m.getSource("lines")) {
      m.addSource("lines", { type: "geojson", data: EMPTY_FC });
      m.addLayer({
        id: "lines",
        type: "line",
        source: "lines",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": ["get", "color"], "line-width": ["get", "width"], "line-opacity": 0.95 },
      });
    }
    if (!m.getSource("points")) {
      m.addSource("points", { type: "geojson", data: EMPTY_FC });
      m.addLayer({
        id: "points-halo",
        type: "circle",
        source: "points",
        paint: {
          "circle-radius": ["+", ["get", "radius"], 6],
          "circle-color": ["get", "color"],
          "circle-opacity": 0.18,
        },
      });
      m.addLayer({
        id: "points",
        type: "circle",
        source: "points",
        paint: {
          "circle-radius": ["get", "radius"],
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#0b0d10",
          "circle-stroke-width": ["case", ["==", ["get", "selected"], 1], 3, 1.5],
        },
      });
    }
    if (!m.getSource("evidence")) {
      m.addSource("evidence", { type: "geojson", data: EMPTY_FC });
      m.addLayer({
        id: "evidence-line",
        type: "line",
        source: "evidence",
        filter: ["==", ["get", "kind"], "line"],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#f5b841", "line-width": 2.5, "line-dasharray": [3, 2] },
      });
      m.addLayer({
        id: "evidence-point",
        type: "circle",
        source: "evidence",
        filter: ["==", ["get", "kind"], "point"],
        paint: {
          "circle-radius": 5,
          "circle-color": "#f5b841",
          "circle-stroke-color": "#0b0d10",
          "circle-stroke-width": 1.5,
        },
      });
    }
    syncData();
  }

  function syncData() {
    const m = map.current;
    if (!m || !loaded.current) return;
    const p = latest.current;
    (m.getSource("lines") as GeoJSONSource | undefined)?.setData(lineFC(p.lines));
    (m.getSource("points") as GeoJSONSource | undefined)?.setData(pointFC(p.points));
    (m.getSource("evidence") as GeoJSONSource | undefined)?.setData(evidenceFC(p.evidence));

    labelMarkers.current.forEach((mk) => mk.remove());
    labelMarkers.current = p.points
      .filter((pt) => pt.label)
      .map((pt) => {
        const node = document.createElement("div");
        node.className =
          "pointer-events-none rounded bg-[#0b0d10]/85 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#ece9e1] ring-1 ring-white/10";
        node.textContent = pt.label ?? "";
        return new Marker({ element: node, anchor: "left", offset: [10, 0] }).setLngLat([pt.lon, pt.lat]).addTo(m);
      });

    evidenceMarker.current?.remove();
    evidenceMarker.current = null;
    if (p.evidence) {
      const ev = p.evidence;
      const mid: [number, number] = [(ev.point[0] + ev.target[0]) / 2, (ev.point[1] + ev.target[1]) / 2];
      const node = document.createElement("div");
      node.className =
        "pointer-events-none rounded bg-[#0b0d10]/90 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#f5b841] ring-1 ring-white/10";
      node.textContent = ev.label;
      evidenceMarker.current = new Marker({ element: node, anchor: "bottom", offset: [0, 4] })
        .setLngLat(mid)
        .addTo(m);
    }
  }

  function fit() {
    const m = map.current;
    const p = latest.current;
    if (!m || !loaded.current) return;
    const b = p.fitBounds;
    if (b)
      m.fitBounds(
        [
          [b[0], b[1]],
          [b[2], b[3]],
        ],
        { padding: 60, maxZoom: 15, duration: 600 },
      );
  }

  // Redraw when data changes.
  useEffect(() => {
    syncData();
  }, [props.lines, props.points, props.evidence]);

  // Refit when the requested key changes.
  useEffect(() => {
    fit();
  }, [props.fitKey]);

  // Fly to a feature.
  useEffect(() => {
    const m = map.current;
    if (!m || !props.flyTo || !loaded.current) return;
    m.flyTo({ center: [props.flyTo.lon, props.flyTo.lat], zoom: props.flyTo.zoom ?? 16, duration: 900 });
    // Only a new flyKey should trigger a fly; the target is read from the latest props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.flyKey]);

  // Box drawing for custom areas.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const canvas = m.getCanvasContainer();
    let box: HTMLDivElement | null = null;
    const down = (e: MouseEvent) => {
      if (!latest.current.drawEnabled) return;
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      boxStart.current = m.unproject([e.clientX - rect.left, e.clientY - rect.top]);
      m.dragPan.disable();
      box = document.createElement("div");
      box.className = "absolute border-2 border-dashed border-[#2ee6c5] bg-[#2ee6c5]/10 pointer-events-none";
      canvas.appendChild(box);
    };
    const move = (e: MouseEvent) => {
      if (!boxStart.current || !box) return;
      const rect = canvas.getBoundingClientRect();
      const a = m.project(boxStart.current);
      const b = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      box.style.left = `${Math.min(a.x, b.x)}px`;
      box.style.top = `${Math.min(a.y, b.y)}px`;
      box.style.width = `${Math.abs(a.x - b.x)}px`;
      box.style.height = `${Math.abs(a.y - b.y)}px`;
    };
    const up = (e: MouseEvent) => {
      if (!boxStart.current) return;
      const rect = canvas.getBoundingClientRect();
      const end = m.unproject([e.clientX - rect.left, e.clientY - rect.top]);
      const s = boxStart.current;
      boxStart.current = null;
      box?.remove();
      box = null;
      m.dragPan.enable();
      const bbox: [number, number, number, number] = [
        Math.min(s.lng, end.lng),
        Math.min(s.lat, end.lat),
        Math.max(s.lng, end.lng),
        Math.max(s.lat, end.lat),
      ];
      if (bbox[2] - bbox[0] > 0.001 && bbox[3] - bbox[1] > 0.001) latest.current.onBoxDrawn?.(bbox);
    };
    canvas.addEventListener("mousedown", down);
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => {
      canvas.removeEventListener("mousedown", down);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, []);

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-border bg-card ${props.className ?? ""}`}>
      {/* MapLibre sets its own position:relative, so the map fills this wrapper with h-full, not inset-0. */}
      <div ref={el} className="h-full w-full" role="region" aria-label={props.ariaLabel} />
    </div>
  );
}
