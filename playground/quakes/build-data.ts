/**
 * Makes `data.json`, the earthquakes of the first page:
 *
 *   bun playground/quakes/build-data.ts
 *
 * Every earthquake of magnitude 5 and up from 2016 to 2025, from the USGS catalog
 * (https://earthquake.usgs.gov/fdsnws/event/1/, public domain). Plate boundaries are Peter
 * Bird's PB2002 model, as packaged by fraxen/tectonicplates (Open Data Commons Attribution). The
 * coastline is Natural Earth's (public domain).
 */
const CATALOG =
  "https://earthquake.usgs.gov/fdsnws/event/1/query?format=csv&eventtype=earthquake&minmagnitude=5&starttime=2016-01-01&endtime=2026-01-01&orderby=time-asc&limit=20000";
const PLATES =
  "https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_boundaries.json";
const COAST =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_coastline.geojson";

const START = Date.UTC(2016, 0, 1);
const HOUR = 3_600_000;
/** Earthquakes from this magnitude up keep their full place, for the timeline and the stats. */
const NAMED = 6.5;

const fetchText = async (url: string) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.text();
};

/** Splits one CSV line, quotes included: USGS quotes the places, which have commas. */
const splitCsv = (line: string) => {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (const char of line) {
    if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) {
      cells.push(cell);
      cell = "";
    } else cell += char;
  }
  cells.push(cell);
  return cells;
};

const round = (value: number, digits: number) => Number(value.toFixed(digits));

type Line = readonly (readonly [number, number])[];

/** Lines as one lon list and one lat list, broken by nulls, as Plotly draws them in one trace. */
const flatten = (lines: readonly Line[]) => {
  const lon: (number | null)[] = [];
  const lat: (number | null)[] = [];
  for (const line of lines) {
    let previous: readonly [number, number] | undefined;
    for (const [x, y] of line) {
      // Break between lines, and where a line crosses the antimeridian: it would be drawn across
      // the whole world.
      if (lon.length && (!previous || Math.abs(x - previous[0]) > 180)) {
        lon.push(null);
        lat.push(null);
      }
      lon.push(round(x, 2));
      lat.push(round(y, 2));
      previous = [x, y];
    }
  }
  return { lon, lat };
};

type Feature = {
  readonly properties: Record<string, string>;
  readonly geometry:
    | { readonly type: "LineString"; readonly coordinates: Line }
    | { readonly type: "MultiLineString"; readonly coordinates: readonly Line[] };
};

const linesOf = (features: readonly Feature[]) =>
  features.flatMap(({ geometry }) =>
    geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates,
  );

const [csv, plates, coast] = await Promise.all([
  fetchText(CATALOG),
  fetchText(PLATES).then((text) => JSON.parse(text).features as Feature[]),
  fetchText(COAST).then((text) => JSON.parse(text).features as Feature[]),
]);

const [header, ...rows] = csv.trim().split("\n");
const column = Object.fromEntries(splitCsv(header!).map((name, index) => [name, index]));

const quakes = { hour: [] as number[], lat: [], lon: [], depth: [], mag: [], region: [] } as Record<
  "hour" | "lat" | "lon" | "depth" | "mag" | "region",
  number[]
>;
const regions: string[] = [];
const regionIndex = new Map<string, number>();
const named: Record<number, string> = {};

for (const row of rows) {
  const cells = splitCsv(row);
  const mag = Number(cells[column.mag!]);
  const place = cells[column.place!] ?? "";
  // "112 km SSE of Hihifo, Tonga" is in "Tonga"; "Fiji region" is its own.
  const region = place.includes(", ") ? place.slice(place.lastIndexOf(", ") + 2) : place;
  if (!regionIndex.has(region)) regionIndex.set(region, regions.push(region) - 1);
  const index = quakes.hour.length;
  quakes.hour.push(Math.round((Date.parse(cells[column.time!]!) - START) / HOUR));
  quakes.lat.push(round(Number(cells[column.latitude!]), 2));
  quakes.lon.push(round(Number(cells[column.longitude!]), 2));
  quakes.depth.push(Math.max(0, Math.round(Number(cells[column.depth!]))));
  quakes.mag.push(round(mag, 1));
  quakes.region.push(regionIndex.get(region)!);
  if (mag >= NAMED) named[index] = place;
}

const subduction = plates.filter((feature) => feature.properties.Type === "subduction");
const otherBoundaries = plates.filter((feature) => feature.properties.Type !== "subduction");

const data = {
  start: new Date(START).toISOString(),
  quakes,
  regions,
  named,
  plates: {
    subduction: flatten(linesOf(subduction)),
    other: flatten(linesOf(otherBoundaries)),
  },
  coast: flatten(linesOf(coast)),
};

const file = new URL("./data.json", import.meta.url);
await Bun.write(file, JSON.stringify(data));
console.log(
  `${quakes.hour.length} earthquakes, ${regions.length} regions, ${Object.keys(named).length} named: ${file.pathname}`,
);
