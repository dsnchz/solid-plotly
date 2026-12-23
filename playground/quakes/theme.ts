import type { PlotlyLayout } from "../../src";

/** Seismograph paper: the colours of the page, for Plotly as well as for CSS. */
export const INK = "#1f1b16";
export const QUIET = "#7a7164";
export const RULE = "#d8cfbf";
export const PAPER = "#f4efe5";
export const CARD = "#fbf8f2";
export const RED = "#c2321f";
export const SEA = "#dfe4e1";
export const LAND = "#ebe2cf";

/**
 * Depth, from red at the surface to deep indigo, as on USGS maps. Most quakes are shallow, so
 * the colours change fastest near the top.
 */
export const DEPTH_SCALE: [number, string][] = [
  [0, "#c2321f"],
  [0.05, "#e5642c"],
  [0.12, "#efa43a"],
  [0.25, "#9fb36b"],
  [0.45, "#3f8f9b"],
  [0.7, "#2f5f9e"],
  [1, "#2a2a6e"],
];

const channels = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));

/** The colour DEPTH_SCALE gives a depth in km, for the places Plotly takes colours only. */
export const depthColor = (depth: number) => {
  const t = Math.min(1, Math.max(0, depth / 700));
  const upper = DEPTH_SCALE.findIndex(([stop]) => stop >= t);
  const [stop1, color1] = DEPTH_SCALE[Math.max(0, upper - 1)]!;
  const [stop2, color2] = DEPTH_SCALE[upper]!;
  const f = stop2 === stop1 ? 0 : (t - stop1) / (stop2 - stop1);
  const a = channels(color1);
  const b = channels(color2);
  return `rgb(${a.map((value, k) => Math.round(value + (b[k]! - value) * f)).join(",")})`;
};

export const FONT = { family: "ui-sans-serif, system-ui, sans-serif", size: 12, color: INK };

/** What every plot's layout starts from. */
export const BASE_LAYOUT: PlotlyLayout = {
  font: FONT,
  paper_bgcolor: "rgba(0,0,0,0)",
  plot_bgcolor: "rgba(0,0,0,0)",
  autosize: true,
  hoverlabel: {
    bgcolor: CARD,
    bordercolor: INK,
    font: { family: FONT.family, size: 12, color: INK },
  },
  showlegend: false,
};

export const AXIS = {
  color: QUIET,
  gridcolor: RULE,
  linecolor: RULE,
  zerolinecolor: RULE,
  tickfont: { size: 11, color: QUIET },
};

/** A quake's marker size, by magnitude: the area grows with energy, within reason. */
export const sizeOf = (mag: number) => 2.5 + (mag - 5) ** 2 * 2.6;
