# Data rules

1. **Real data only.** Never generate fake, mock, or synthetic mine or trail data, including in tests. Test inputs are the recorded USGS responses in `fixtures/`, the downloaded demo GPX files in `demo-data/`, or live USGS responses.
2. **Fixtures are recorded.** Each fixture is the raw JSON from a real USGS query, saved with a `.meta.json` sidecar that holds the query URL, the parameters, the bbox, the capture time in UTC, and the feature count. `npm run fixtures` refreshes them and prints the change in counts.
3. **Never change expected numbers to make a test pass.** If a number moves, investigate, explain it in `TEST_REPORT.md`, and only then decide.
4. **Every flagged feature is traceable.** Show `ftr_type`, distance in metres, `topo_name`, `topo_date`, `topo_scale`, `objectid`, `gda_id`, and a "View USGS source record" link: `https://energy.usgs.gov/arcgis/rest/services/Hosted/USMin_Symbols/FeatureServer/0/query?where=objectid%3D{id}&outFields=*&f=html`.
5. **Matched scanned sheets are real links only.** The sheet link comes from the TNM Access index (`tnmaccess.nationalmap.gov`). Match by scan id in the file name first. If nothing matches, show only the source record.
6. **Zero results are data.** Show the explicit no-features sentence. A failed request is a retry state, never zero.
7. **Distances:** point-to-segment in metres, per track segment. Never measure across a gap between segments. Dedupe by objectid, keeping the minimum distance.
8. **Credits:** "Built by Neeraj Kumar" only.
