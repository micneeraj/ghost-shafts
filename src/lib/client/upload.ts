import { parseGpx } from "@/lib/engine/gpx";
import type { Route } from "@/lib/engine/types";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Reads and parses GPX files. Returns routes plus per-file errors (never throws for one bad file). */
export async function readGpxFiles(files: File[], idPrefix: string): Promise<{ routes: Route[]; errors: string[] }> {
  const routes: Route[] = [];
  const errors: string[] = [];
  let n = 0;
  for (const f of files) {
    if (f.size > MAX_FILE_BYTES) {
      errors.push(`${f.name}: larger than 10 MB.`);
      continue;
    }
    try {
      const parsed = parseGpx(await f.text(), f.name.replace(/\.gpx$/i, ""));
      for (const r of parsed) routes.push({ ...r, id: `${idPrefix}${++n}` });
    } catch (e) {
      errors.push(`${f.name}: ${e instanceof Error ? e.message : "could not be read"}`);
    }
  }
  return { routes, errors };
}
