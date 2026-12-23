import { createMemo } from "solid-js";

import type { PlotlyData, PlotlyLayout } from "../../src";
import {
  type Area,
  areaAround,
  areaNear,
  DEPTH,
  eastOf,
  LABEL,
  LAT,
  LON,
  MAG,
  MAX_DEPTH,
  placeOf,
  PLATES,
} from "./catalog";
import type { Explorer } from "./explorer";
import { Plot } from "./plotly";
import { BASE_LAYOUT, DEPTH_SCALE, INK, LAND, RED, RULE, SEA, sizeOf } from "./theme";

const BOUNDARIES: PlotlyData[] = [
  {
    type: "scattergeo",
    mode: "lines",
    ...PLATES.other,
    line: { color: "#b3a78f", width: 1 },
    hoverinfo: "skip",
  },
  {
    type: "scattergeo",
    mode: "lines",
    ...PLATES.subduction,
    line: { color: RED, width: 1.6 },
    opacity: 0.55,
    hoverinfo: "skip",
  },
];

const quakes = (indices: readonly number[], inside: boolean): PlotlyData => ({
  type: "scattergeo",
  mode: "markers",
  lon: indices.map((i) => LON[i]!),
  lat: indices.map((i) => LAT[i]!),
  text: indices.map((i) => LABEL[i]!),
  customdata: [...indices],
  hovertemplate: "%{text}<extra></extra>",
  marker: {
    size: indices.map((i) => sizeOf(MAG[i]!)),
    color: indices.map((i) => DEPTH[i]!),
    cmin: 0,
    cmax: MAX_DEPTH,
    colorscale: DEPTH_SCALE,
    opacity: inside ? 0.95 : 0.28,
    line: { color: INK, width: inside ? 0.4 : 0 },
  },
});

/** The area's edge, a point a degree, so that it bends with the globe. */
const outline = (area: Area): PlotlyData => {
  const east = eastOf(area);
  const lon: number[] = [];
  const lat: number[] = [];
  const add = (x: number, y: number) => {
    lon.push(x > 180 ? x - 360 : x);
    lat.push(y);
  };
  for (let x = area.west; x < east; x++) add(x, area.north);
  for (let y = area.north; y > area.south; y--) add(east, y);
  for (let x = east; x > area.west; x--) add(x, area.south);
  for (let y = area.south; y <= area.north; y++) add(area.west, y);
  add(area.west, area.north);
  return {
    type: "scattergeo",
    mode: "lines",
    lon,
    lat,
    line: { color: INK, width: 1.5, dash: "dot" },
    hoverinfo: "skip",
  };
};

/** Something Plotly sends with a quake's point: its index in the catalog. */
const indexOf = (point: { readonly customdata?: unknown }) =>
  typeof point.customdata === "number" ? point.customdata : undefined;

/**
 * Every quake of the decade on a globe that turns, with the plates whose edges they draw. Click
 * one, or draw round some, to pick the area the other plots look at.
 */
export const Globe = (props: { readonly explorer: Explorer; readonly drawing: boolean }) => {
  const data = createMemo<PlotlyData[]>(() => {
    const mask = props.explorer.inArea();
    const inside: number[] = [];
    const outside: number[] = [];
    for (const i of props.explorer.world()) (mask[i] ? inside : outside).push(i);
    return [
      ...BOUNDARIES,
      quakes(outside, false),
      quakes(inside, true),
      outline(props.explorer.area()),
    ];
  });

  const layout = createMemo<PlotlyLayout>(() => {
    const area = props.explorer.area();
    const middle = (area.west + eastOf(area)) / 2;
    return {
      ...BASE_LAYOUT,
      margin: { l: 0, r: 0, t: 0, b: 0 },
      dragmode: props.drawing ? "lasso" : "pan",
      // A new area turns the globe to it; until then, it stays where the reader turned it.
      uirevision: `${area.west} ${area.east} ${area.south} ${area.north}`,
      geo: {
        projection: {
          type: "orthographic",
          rotation: {
            lon: middle > 180 ? middle - 360 : middle,
            lat: (area.south + area.north) / 3,
          },
        },
        bgcolor: "rgba(0,0,0,0)",
        showocean: true,
        oceancolor: SEA,
        showland: true,
        landcolor: LAND,
        showcoastlines: true,
        coastlinecolor: "#a99f8b",
        coastlinewidth: 0.6,
        showcountries: false,
        showframe: false,
        lonaxis: { showgrid: true, gridcolor: RULE, gridwidth: 0.5, dtick: 30 },
        lataxis: { showgrid: true, gridcolor: RULE, gridwidth: 0.5, dtick: 30 },
      },
    };
  });

  // Plotly reports a click at the end of a drag that turned the globe, over whatever quake the
  // pointer stopped on: only a click that stayed in place picks a quake.
  let pressed = { x: 0, y: 0 };

  return (
    <div class="fill" onPointerDown={(event) => (pressed = { x: event.clientX, y: event.clientY })}>
      <Plot
        id="globe"
        data={data()}
        layout={layout()}
        config={{ displayModeBar: false, scrollZoom: false }}
        style={{ width: "100%", height: "100%" }}
        onClick={(event) => {
          const moved = Math.hypot(
            event.event.clientX - pressed.x,
            event.event.clientY - pressed.y,
          );
          const i = indexOf(event.points[0] ?? {});
          if (moved > 4 || i === undefined) return;
          props.explorer.setArea(areaNear(placeOf(i), LON[i]!, LAT[i]!));
        }}
        onSelected={(event) => {
          const indices = (event?.points ?? []).flatMap((point) => indexOf(point) ?? []);
          if (indices.length >= 3) props.explorer.setArea(areaAround("Your selection", indices));
        }}
      />
    </div>
  );
};
