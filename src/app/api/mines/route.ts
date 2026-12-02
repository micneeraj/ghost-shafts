import { NextResponse } from "next/server";
import { MINES_URL, parseBbox, queryAll, usgsUnavailable } from "@/lib/usgs/client";
import { toMineFeature } from "@/lib/usgs/mapping";

export async function GET(req: Request) {
  const bbox = parseBbox(new URL(req.url).searchParams.get("bbox"));
  if (!bbox) return NextResponse.json({ error: "Invalid bbox" }, { status: 400 });
  try {
    const raw = await queryAll<{ attributes: Record<string, unknown>; geometry?: { x: number; y: number } }>(
      MINES_URL,
      {
        where: "1=1",
        geometry: bbox.join(","),
        geometryType: "esriGeometryEnvelope",
        inSR: "4326",
        outSR: "4326",
        outFields: "objectid,ftr_type,ftr_name,topo_name,topo_date,topo_scale,gda_id,scanid,state,county",
        returnGeometry: "true",
        resultRecordCount: "2000",
      },
      "USGS mine symbols",
    );
    const features = raw.map(toMineFeature).filter((f): f is NonNullable<typeof f> => f !== null);
    return NextResponse.json({ features, count: features.length, source: "USGS USMin_Symbols FeatureServer/0" });
  } catch (e) {
    return usgsUnavailable(e);
  }
}
