import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export { MINE_RECORD_HTML } from "./urls";

export const MINES_URL = "https://energy.usgs.gov/arcgis/rest/services/Hosted/USMin_Symbols/FeatureServer/0/query";
export const TRAILS_URL = "https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer/37/query";
export const TNM_PRODUCTS_URL = "https://tnmaccess.nationalmap.gov/api/v1/products";
export class UpstreamError extends Error {
  constructor(
    message: string,
    public readonly source: string,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 15_000;
const RETRIES = 2; // total attempts = 1 + RETRIES
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MEM_MAX = 200;
const DEV_CACHE_DIR = path.join(process.cwd(), ".cache", "usgs");

type Entry = { at: number; body: unknown };
const mem = new Map<string, Entry>();

function memGet(key: string): unknown | undefined {
  const e = mem.get(key);
  if (!e) return undefined;
  if (Date.now() - e.at > CACHE_TTL_MS) {
    mem.delete(key);
    return undefined;
  }
  mem.delete(key);
  mem.set(key, e); // LRU refresh
  return e.body;
}

function memSet(key: string, body: unknown) {
  mem.set(key, { at: Date.now(), body });
  if (mem.size > MEM_MAX) mem.delete(mem.keys().next().value as string);
}

function devFile(key: string): string {
  return path.join(DEV_CACHE_DIR, createHash("sha1").update(key).digest("hex") + ".json");
}

function fileGet(key: string): unknown | undefined {
  if (process.env.NODE_ENV === "production") return undefined;
  try {
    const f = devFile(key);
    const st = fs.statSync(f);
    if (Date.now() - st.mtimeMs > CACHE_TTL_MS) return undefined;
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch {
    return undefined;
  }
}

function fileSet(key: string, body: unknown) {
  if (process.env.NODE_ENV === "production") return;
  try {
    fs.mkdirSync(DEV_CACHE_DIR, { recursive: true });
    fs.writeFileSync(devFile(key), JSON.stringify(body));
  } catch {
    /* cache is best-effort */
  }
}

/** GET + JSON with a 15 s timeout, 2 retries with backoff, and LRU + dev file cache. */
export async function getJson<T = unknown>(url: string, source: string): Promise<T> {
  const cached = (memGet(url) ?? fileGet(url)) as T | undefined;
  if (cached !== undefined) return cached;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 800 * 2 ** (attempt - 1)));
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { "User-Agent": "GhostShafts/1.0 (+https://github.com)", Accept: "application/json" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as T & { error?: { message?: string } };
      if (body && typeof body === "object" && "error" in body && body.error) {
        throw new Error(`service error: ${body.error.message ?? "unknown"}`);
      }
      memSet(url, body);
      fileSet(url, body);
      return body;
    } catch (e) {
      lastErr = e;
    }
  }
  throw new UpstreamError(lastErr instanceof Error ? lastErr.message : "unknown error", source);
}

/** Paginates an ArcGIS query (exceededTransferLimit) and merges all features. */
export async function queryAll<T>(base: string, params: Record<string, string>, source: string): Promise<T[]> {
  const out: T[] = [];
  let offset = 0;
  for (let page = 0; page < 50; page++) {
    const q = new URLSearchParams({ ...params, resultOffset: String(offset), f: "json" });
    const json = await getJson<{ features: T[]; exceededTransferLimit?: boolean }>(`${base}?${q}`, source);
    out.push(...json.features);
    if (!json.exceededTransferLimit || json.features.length === 0) return out;
    offset += json.features.length;
  }
  throw new UpstreamError("too many pages", source);
}

export function parseBbox(raw: string | null): [number, number, number, number] | null {
  if (!raw) return null;
  const p = raw.split(",").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isFinite(n))) return null;
  const [minLon, minLat, maxLon, maxLat] = p;
  if (minLon >= maxLon || minLat >= maxLat) return null;
  if (Math.abs(maxLon - minLon) > 1 || Math.abs(maxLat - minLat) > 1) return null; // keep queries small
  return [minLon, minLat, maxLon, maxLat];
}

/** Standard response when USGS can't be reached: never a silent zero. */
export function usgsUnavailable(e: unknown): Response {
  const source = e instanceof UpstreamError ? e.source : "USGS";
  return Response.json({ error: "USGS service didn't respond, retry.", source, retryable: true }, { status: 503 });
}
