import { NextResponse } from "next/server";
import { TRAILS_URL, parseBbox, queryAll, usgsUnavailable } from "@/lib/usgs/client";
import { toTrail } from "@/lib/usgs/mapping";

export async function GET(req: Request) {
  const bbox = parseBbox(new URL(req.url).searchParams.get("bbox"));
  if (!bbox) return NextResponse.json({ error: "Invalid bbox" }, { status: 400 });
  try {
    const raw = await queryAll<{ attributes: Record<string, unknown>; geometry?: { paths?: number[][][] } }>(
      TRAILS_URL,
      {
        where: "1=1",
        geometry: bbox.join(","),
        geometryType: "esriGeometryEnvelope",
        inSR: "4326",
        outSR: "4326",
        outFields: "name,lengthmiles,hikerpedestrian,bicycle,motorcycle,permanentidentifier,objectid",
        returnGeometry: "true",
        resultRecordCount: "2000",
      },
      "USGS National Map trails",
    );
    const trails = raw.map(toTrail).filter((t): t is NonNullable<typeof t> => t !== null);
    return NextResponse.json({ trails, count: trails.length, source: "USGS National Map transportation MapServer/37" });
  } catch (e) {
    return usgsUnavailable(e);
  }
}
