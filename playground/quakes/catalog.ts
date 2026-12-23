import data from "./data.json";

/** The catalog's earthquakes, one typed array per column. Index `i` is the same quake in all. */
const START = Date.parse(data.start);
const HOUR = 3_600_000;

export const COUNT = data.quakes.hour.length;
export const HOURS = Uint32Array.from(data.quakes.hour);
export const LAT = Float32Array.from(data.quakes.lat);
export const LON = Float32Array.from(data.quakes.lon);
export const DEPTH = Uint16Array.from(data.quakes.depth);
export const MAG = Float32Array.from(data.quakes.mag);
const REGION = Uint16Array.from(data.quakes.region);
const NAMED = data.named as Record<string, string>;

export const PLATES = data.plates;
export const COAST = data.coast;

/** The first and the last hour of the catalog. */
export const SPAN = [0, HOURS[COUNT - 1]!] as const;
export const MAX_DEPTH = 700;

export const dateOf = (hour: number) => new Date(START + hour * HOUR);
export const hourOf = (date: string | number | Date) =>
  Math.round((new Date(date).getTime() - START) / HOUR);

/** Where a quake was: its full place when it was big enough to be named, else its region. */
export const placeOf = (i: number) => NAMED[i] ?? data.regions[REGION[i]!]!;

export const dayOf = (hour: number) => dateOf(hour).toISOString().slice(0, 10);

/** Each quake's hover label, made once. */
export const LABEL = Array.from(
  { length: COUNT },
  (_, i) =>
    `<b>M${MAG[i]!.toFixed(1)}</b> · ${DEPTH[i]} km deep<br>${placeOf(i)}<br>${dayOf(HOURS[i]!)}`,
);

/**
 * An area of the world, a box in longitude and latitude. `west > east` crosses the antimeridian:
 * there, longitudes run on past 180 so the area stays in one piece.
 */
export type Area = {
  readonly name: string;
  readonly west: number;
  readonly east: number;
  readonly south: number;
  readonly north: number;
  /** Where the 3D view looks from, in Plotly's scene units. */
  readonly eye?: { readonly x: number; readonly y: number; readonly z: number };
};

/** A longitude as the area's x: past 180 for an area that crosses the antimeridian. */
export const xIn = (area: Area, lon: number) =>
  area.west > area.east && lon < 0 ? lon + 360 : lon;

export const eastOf = (area: Area) => (area.west > area.east ? area.east + 360 : area.east);

export const contains = (area: Area, lon: number, lat: number) => {
  if (lat < area.south || lat > area.north) return false;
  const x = xIn(area, lon);
  return x >= area.west && x <= eastOf(area);
};

export const PRESETS: readonly Area[] = [
  {
    name: "Tonga & Kermadec",
    west: 172,
    east: -170,
    south: -38,
    north: -13,
    eye: { x: 0.45, y: -1.6, z: 0.3 },
  },
  { name: "Japan", west: 128, east: 150, south: 25, north: 47, eye: { x: -1.2, y: -1.6, z: 0.5 } },
  { name: "Andes", west: -82, east: -60, south: -36, north: -2, eye: { x: -1.9, y: -0.6, z: 0.3 } },
  {
    name: "Sumatra & Java",
    west: 92,
    east: 125,
    south: -13,
    north: 9,
    eye: { x: 0.4, y: -2, z: 0.45 },
  },
  {
    name: "Aleutians & Alaska",
    west: 165,
    east: -140,
    south: 47,
    north: 66,
    eye: { x: 0.3, y: -2, z: 0.6 },
  },
  {
    name: "Turkey & Iran",
    west: 24,
    east: 63,
    south: 24,
    north: 43,
    eye: { x: 0.5, y: -2, z: 0.8 },
  },
];

/** The smallest box round some points: the shorter way round the world. */
export const areaAround = (name: string, indices: readonly number[]): Area => {
  let south = 90;
  let north = -90;
  let west = 180;
  let east = -180;
  // The same longitudes on 0..360, for points on both sides of the antimeridian.
  let west360 = 360;
  let east360 = 0;
  for (const i of indices) {
    const lon = LON[i]!;
    const lat = LAT[i]!;
    south = Math.min(south, lat);
    north = Math.max(north, lat);
    west = Math.min(west, lon);
    east = Math.max(east, lon);
    const lon360 = lon < 0 ? lon + 360 : lon;
    west360 = Math.min(west360, lon360);
    east360 = Math.max(east360, lon360);
  }
  const wraps = east360 - west360 < east - west;
  const pad = 1;
  return {
    name,
    west: (wraps ? west360 : west) - pad,
    east: (wraps ? east360 - 360 : east) + pad,
    south: Math.max(-90, south - pad),
    north: Math.min(90, north + pad),
  };
};

/** A box round one quake. */
export const areaNear = (name: string, lon: number, lat: number, half = 9): Area => {
  const west = lon - half;
  const east = lon + half;
  return {
    name,
    west: west < -180 ? west + 360 : west,
    east: east > 180 ? east - 360 : east,
    south: Math.max(-90, lat - half),
    north: Math.min(90, lat + half),
  };
};

/** Gutenberg and Richter's law, fitted: log10 N(≥M) = a − b·M. `error` is b's standard error. */
export type Fit = { readonly a: number; readonly b: number; readonly error: number };

/**
 * Gutenberg and Richter's b-value of some magnitudes from `complete` up, by Aki's maximum
 * likelihood (1965), with Utsu's correction for magnitudes rounded to 0.1: how much rarer each
 * step up in magnitude is. Close to 1 for most of the world.
 */
export const bValue = (magnitudes: readonly number[], complete: number): Fit | undefined => {
  let sum = 0;
  let n = 0;
  for (const m of magnitudes) {
    if (m < complete - 0.05) continue;
    sum += m;
    n++;
  }
  if (n < 30) return undefined;
  const b = Math.LOG10E / (sum / n - (complete - 0.05));
  return { b, error: b / Math.sqrt(n), a: Math.log10(n) + b * complete };
};
