import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Method & Limits" };

const SOURCES = [
  {
    name: "USGS Mine Symbols (USMin_Symbols FeatureServer/0)",
    use: "Recorded mine, prospect and adit map points, with topo name, date, scale and scan id.",
    href: "https://energy.usgs.gov/arcgis/rest/services/Hosted/USMin_Symbols/FeatureServer/0",
  },
  {
    name: "USGS National Map transportation, layer 37 (Trails)",
    use: "Official trail geometry and names for Area Scan.",
    href: "https://carto.nationalmap.gov/arcgis/rest/services/transportation/MapServer/37",
  },
  {
    name: "USGS TNM Access API (Historical Topographic Maps)",
    use: "Finds the scanned sheet that matches a record’s scan id, when the index has it.",
    href: "https://tnmaccess.nationalmap.gov/api/v1/products",
  },
  {
    name: "Esri World Imagery",
    use: "Satellite basemap, context only. Not verification.",
    href: "https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9",
  },
  {
    name: "Carto dark basemap (OpenStreetMap contributors)",
    use: "Normal basemap.",
    href: "https://carto.com/attributions",
  },
];

export default function Page() {
  return (
    <div className="mx-auto max-w-4xl px-5 py-10">
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Method &amp; Limits</p>
      <h1 className="font-display mt-2 text-4xl sm:text-5xl">What a match means, and what it doesn’t</h1>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">
        Ghost Shafts lists map symbols that USGS digitized from historical topographic maps. It is a way to see what
        those maps recorded near a route. It is not a safety assessment or a survey.
      </p>

      <div className="mt-10 grid gap-5">
        <Card className="p-6">
          <h2 className="font-display text-xl">The 50 m rule</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            A feature is listed when its recorded map point lies within 50 metres of any part of a GPX track. Distance
            is measured from the point to the nearest segment. Each track segment is measured on its own, so a gap
            between two segments never creates a match. Each feature is listed once, at its smallest distance.
          </p>
        </Card>

        <Card className="p-6">
          <h2 className="font-display text-xl">Positional accuracy</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Symbols were placed by hand on paper maps at the scale of the sheet. Older and smaller-scale maps (for
            example 1:62,500 or 1:100,000) can be tens of metres away from where a feature really was. A 4 m distance is
            still only the distance to the recorded point.
          </p>
        </Card>

        <Card className="p-6">
          <h2 className="font-display text-xl">Condition today is unknown</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            A recorded feature is a symbol from a map published between 1886 and 2006. This tool does not know whether
            it still exists, whether it can be entered, is filled in, is fenced, or is safe. Satellite imagery is shown only as context. It
            is not verification.
          </p>
        </Card>

        <Card className="p-6">
          <h2 className="font-display text-xl">What is not in the data</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
            <li>Informal paths, social trails, and most unofficial routes. Area Scan uses official trails only.</li>
            <li>Quarry swimming spots and other places that are not mapped as trails.</li>
            <li>Features that were never printed on a digitized sheet.</li>
            <li>Anything that happened after the map date.</li>
          </ul>
        </Card>

        <Card className="p-6">
          <h2 className="font-display text-xl">Feature classification</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Tier 1: shafts (including air and vertical shafts). Tier 2: adits. Tier 3: prospect pits. Tier 4: everything
            else, such as quarries, dumps and tailings. Ranking orders by tier, then by distance. It describes how the
            record is classified, not how dangerous anything is.
          </p>
        </Card>

        <Card className="p-6">
          <h2 className="font-display text-xl">Data sources</h2>
          <ul className="mt-3 space-y-3 text-sm">
            {SOURCES.map((s) => (
              <li key={s.name}>
                <a
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-accent underline underline-offset-4"
                >
                  {s.name} ↗
                </a>
                <p className="text-muted-foreground">{s.use}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">
            Each report shows the time the USGS data was queried. Requests go through this site’s server, which caches
            responses for a day and retries failed requests twice. If USGS does not respond, the page says so rather
            than showing zero.
          </p>
        </Card>
      </div>
      <p className="mt-10 text-sm">
        <Link href="/check" className="text-accent underline underline-offset-4">
          Back to Route Check
        </Link>
      </p>
    </div>
  );
}
