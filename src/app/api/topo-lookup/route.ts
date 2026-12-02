import { NextResponse } from "next/server";
import { TNM_PRODUCTS_URL, getJson } from "@/lib/usgs/client";

interface TnmItem {
  title: string;
  publicationDate?: string;
  downloadURL?: string | null;
  metaUrl?: string;
  boundingBox?: { minX: number; maxX: number; minY: number; maxY: number };
}

/**
 * Finds the scanned USGS Historical Topographic Map sheet for one mine record.
 * Match order: (1) scanid appears in the sheet's file name (exact sheet),
 * (2) title names the same quad + year + scale and the point lies inside its extent.
 * If neither matches, returns found:false and the caller shows the source record only.
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const lon = Number(sp.get("lon")),
    lat = Number(sp.get("lat"));
  const scanid = sp.get("scanid");
  const topoName = sp.get("topo_name") ?? "";
  const topoDate = sp.get("topo_date") ?? "";
  const topoScale = sp.get("topo_scale") ?? "";
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || !topoName || !topoDate) {
    return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
  }
  const pad = 0.01;
  const q = new URLSearchParams({
    datasets: "Historical Topographic Maps",
    bbox: [lon - pad, lat - pad, lon + pad, lat + pad].join(","),
    max: "100",
    outputFormat: "JSON",
  });
  try {
    const json = await getJson<{ items?: TnmItem[] }>(`${TNM_PRODUCTS_URL}?${q}`, "USGS TNM Access (historical topo)");
    const items = json.items ?? [];
    const containsPoint = (i: TnmItem) =>
      !!i.boundingBox &&
      lon >= i.boundingBox.minX &&
      lon <= i.boundingBox.maxX &&
      lat >= i.boundingBox.minY &&
      lat <= i.boundingBox.maxY;

    let hit: TnmItem | undefined;
    let how: "scanid" | "title" | undefined;
    if (scanid) {
      hit = items.find((i) => i.downloadURL?.includes(`_${scanid}_`));
      if (hit) how = "scanid";
    }
    if (!hit) {
      hit = items.find(
        (i) =>
          i.title.includes(`for ${topoName}, CO ${topoDate}`) &&
          (!topoScale || i.title.includes(`1:${topoScale}-`) || i.downloadURL?.includes(`_${topoScale}_`)) &&
          containsPoint(i),
      );
      if (hit) how = "title";
    }
    if (!hit || !hit.downloadURL) {
      return NextResponse.json({ found: false, reason: "No matching scanned sheet in the TNM index." });
    }
    return NextResponse.json({
      found: true,
      matchedBy: how,
      title: hit.title,
      url: hit.downloadURL,
      sheetInfo: hit.metaUrl ?? null,
    });
  } catch {
    return NextResponse.json(
      { error: "USGS service didn't respond, retry.", retryable: true, found: false },
      { status: 503 },
    );
  }
}
