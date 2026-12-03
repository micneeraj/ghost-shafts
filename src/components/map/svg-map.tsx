"use client";

import { useMemo } from "react";
import type { MapLine, MapPoint } from "./gl-map";
import type { Evidence } from "./evidence";
import { fitTransform, niceScaleBarM, project, type BBoxPlanar, type Planar } from "@/lib/svg/project";

export interface SvgMapProps {
  lines: MapLine[];
  points: MapPoint[];
  evidence?: Evidence | null;
  onPointClick?: (id: number) => void;
  className?: string;
  ariaLabel: string;
}

const W = 1000;
const H = 480;

interface Computed {
  origin: { lon: number; lat: number };
  toPx: (p: Planar) => { px: number; py: number };
  fit: { scale: number; ox: number; oy: number };
  barM: number;
}

/**
 * Static SVG map: routes, shared endpoints, shaft markers, scale bar and
 * attribution, projected from the same geometry the GL map renders.
 */
export function SvgMap(props: SvgMapProps) {
  const computed = useMemo<Computed | null>(() => {
    const lons: number[] = [];
    const lats: number[] = [];
    for (const l of props.lines)
      for (const part of l.parts)
        for (const [lon, lat] of part) {
          lons.push(lon);
          lats.push(lat);
        }
    for (const p of props.points) {
      lons.push(p.lon);
      lats.push(p.lat);
    }
    if (props.evidence) {
      lons.push(props.evidence.point[0], props.evidence.target[0]);
      lats.push(props.evidence.point[1], props.evidence.target[1]);
    }
    if (!lons.length) return null;
    const origin = {
      lon: (Math.min(...lons) + Math.max(...lons)) / 2,
      lat: (Math.min(...lats) + Math.max(...lats)) / 2,
    };
    const projected: Planar[] = [];
    for (const l of props.lines)
      for (const part of l.parts) for (const [lon, lat] of part) projected.push(project(lon, lat, origin));
    for (const p of props.points) projected.push(project(p.lon, p.lat, origin));
    if (props.evidence) {
      projected.push(project(props.evidence.point[0], props.evidence.point[1], origin));
      projected.push(project(props.evidence.target[0], props.evidence.target[1], origin));
    }
    const bbox: BBoxPlanar = {
      minX: Math.min(...projected.map((p) => p.x)),
      minY: Math.min(...projected.map((p) => p.y)),
      maxX: Math.max(...projected.map((p) => p.x)),
      maxY: Math.max(...projected.map((p) => p.y)),
    };
    const fit = fitTransform(bbox, { w: W, h: H, pad: 56 });
    return {
      origin,
      fit,
      barM: niceScaleBarM(fit.scale, 100),
      toPx: (p: Planar) => ({ px: fit.ox + (p.x - bbox.minX) * fit.scale, py: fit.oy + (p.y - bbox.minY) * fit.scale }),
    };
  }, [props.lines, props.points, props.evidence]);

  if (!computed) return <div className={`rounded-2xl border border-border bg-card ${props.className ?? ""}`} />;

  const o = computed.origin;
  const { toPx, fit, barM } = computed;
  const pathOf = (part: [number, number][]) =>
    part
      .map(([lon, lat], i) => {
        const { px, py } = toPx(project(lon, lat, o));
        return `${i === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(" ");
  const pxOf = (lon: number, lat: number) => toPx(project(lon, lat, o));

  const barPx = barM * fit.scale;
  const ev = props.evidence ? props.evidence : null;
  const evA = ev ? pxOf(ev.point[0], ev.point[1]) : null;
  const evB = ev ? pxOf(ev.target[0], ev.target[1]) : null;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-border bg-card ${props.className ?? ""}`}
      data-testid="svg-map"
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full"
        role="img"
        aria-label={props.ariaLabel}
      >
        <rect x="0" y="0" width={W} height={H} fill="#10161b" />

        {/* Routes */}
        {props.lines.map((l) =>
          l.parts.map((part, i) => (
            <path
              key={`${l.id}-${i}`}
              d={pathOf(part)}
              fill="none"
              stroke={l.color}
              strokeWidth={l.width ?? 4}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.95}
            />
          )),
        )}

        {/* Evidence line: recorded point to nearest route point, with distance label. */}
        {ev && evA && evB && (
          <g>
            <line
              x1={evA.px}
              y1={evA.py}
              x2={evB.px}
              y2={evB.py}
              stroke="#f5b841"
              strokeWidth={2.5}
              strokeDasharray="6 4"
              data-testid="evidence-line"
            />
            <circle cx={evA.px} cy={evA.py} r={5} fill="#f5b841" stroke="#0b0d10" strokeWidth={1.5} />
            <circle cx={evB.px} cy={evB.py} r={3} fill="#ece9e1" stroke="#0b0d10" strokeWidth={1} />
            <text
              x={(evA.px + evB.px) / 2}
              y={(evA.py + evB.py) / 2 - 6}
              fill="#f5b841"
              fontSize={13}
              fontWeight={600}
              textAnchor="middle"
              data-testid="evidence-label"
            >
              {ev.label}
            </text>
          </g>
        )}

        {/* Recorded features / endpoints */}
        {props.points.map((p) => {
          const { px, py } = pxOf(p.lon, p.lat);
          const clickable = props.onPointClick != null;
          const g = (
            <g
              key={p.id}
              role={clickable ? "button" : undefined}
              tabIndex={clickable ? 0 : undefined}
              aria-label={clickable ? `${p.label ?? "recorded feature"} ${p.id}` : undefined}
              onClick={clickable ? () => props.onPointClick?.(p.id) : undefined}
              onKeyDown={
                clickable
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        props.onPointClick?.(p.id);
                      }
                    }
                  : undefined
              }
              className={clickable ? "cursor-pointer" : undefined}
            >
              <circle cx={px} cy={py} r={p.radius + 6} fill={p.color} opacity={0.18} />
              <circle
                cx={px}
                cy={py}
                r={p.radius}
                fill={p.color}
                stroke="#0b0d10"
                strokeWidth={p.selected ? 3 : 1.5}
              />
              {p.label && (
                <text x={px + p.radius + 6} y={py + 4} fill="#ece9e1" fontSize={12} fontWeight={600}>
                  {p.label}
                </text>
              )}
            </g>
          );
          return g;
        })}

        {/* Scale bar */}
        <g>
          <rect x={24} y={H - 34} width={barPx + 2} height={4} fill="#0b0d10" opacity={0.6} rx={2} />
          <rect x={25} y={H - 33} width={barPx} height={2} fill="#ece9e1" />
          <text x={25} y={H - 40} fill="#a3acb6" fontSize={12}>
            {barM >= 1000 ? `${barM / 1000} km` : `${barM} m`}
          </text>
        </g>

        {/* Attribution */}
        <text x={W - 16} y={H - 14} fill="#7d868f" fontSize={11} textAnchor="end">
          USGS Mine Symbols · USGS Historical Topographic Maps
        </text>
      </svg>
    </div>
  );
}


