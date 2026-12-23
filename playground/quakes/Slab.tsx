import { createMemo } from "solid-js";

import type { PlotlyData, PlotlyLayout } from "../../src";
import {
  type Area,
  COAST,
  contains,
  DEPTH,
  eastOf,
  LABEL,
  LAT,
  LON,
  MAG,
  MAX_DEPTH,
  PLATES,
  xIn,
} from "./catalog";
import type { Explorer } from "./explorer";
import { Plot } from "./plotly";
import { AXIS, BASE_LAYOUT, DEPTH_SCALE, INK, QUIET, RED, RULE, SEA, sizeOf } from "./theme";

type Lines = { readonly lon: readonly (number | null)[]; readonly lat: readonly (number | null)[] };

/** The part of some lines inside the area, on its surface. */
const surface = (lines: Lines, area: Area, line: { color: string; width: number }): PlotlyData => {
  const x: (number | null)[] = [];
  const y: (number | null)[] = [];
  const z: (number | null)[] = [];
  let broken = true;
  for (let k = 0; k < lines.lon.length; k++) {
    const lon = lines.lon[k];
    const lat = lines.lat[k];
    if (lon == null || lat == null || !contains(area, lon, lat)) {
      if (!broken) {
        x.push(null);
        y.push(null);
        z.push(null);
      }
      broken = true;
      continue;
    }
    x.push(xIn(area, lon));
    y.push(lat);
    z.push(0);
    broken = false;
  }
  return { type: "scatter3d", mode: "lines", x, y, z, line, hoverinfo: "skip" };
};

/**
 * How deep the box is drawn, against its longer side. A slab is thin and an area is wide: to
 * scale, the depths would be a sliver.
 */
const DEPTH_SHARE = 0.6;
const KM_PER_DEGREE = 111.2;

/**
 * The area's quakes in 3D, under the coast and the trenches: where one plate dives beneath
 * another, its quakes follow it down, sometimes for 700 km.
 */
export const Slab = (props: { readonly explorer: Explorer }) => {
  const ground = createMemo<PlotlyData[]>(() => {
    const area = props.explorer.area();
    const west = area.west;
    const east = eastOf(area);
    return [
      {
        type: "mesh3d",
        x: [west, east, east, west],
        y: [area.south, area.south, area.north, area.north],
        z: [0, 0, 0, 0],
        i: [0, 0],
        j: [1, 2],
        k: [2, 3],
        color: SEA,
        opacity: 0.45,
        hoverinfo: "skip",
      },
      surface(COAST, area, { color: QUIET, width: 3 }),
      surface(PLATES.subduction, area, { color: RED, width: 6 }),
    ];
  });

  const data = createMemo<PlotlyData[]>(() => {
    const area = props.explorer.area();
    const indices = props.explorer.local();
    return [
      ...ground(),
      {
        type: "scatter3d",
        mode: "markers",
        x: indices.map((i) => xIn(area, LON[i]!)),
        y: indices.map((i) => LAT[i]!),
        z: indices.map((i) => -DEPTH[i]!),
        text: indices.map((i) => LABEL[i]!),
        hovertemplate: "%{text}<extra></extra>",
        marker: {
          size: indices.map((i) => sizeOf(MAG[i]!) * 0.75),
          color: indices.map((i) => DEPTH[i]!),
          cmin: 0,
          cmax: MAX_DEPTH,
          colorscale: DEPTH_SCALE,
          opacity: 0.9,
          line: { color: INK, width: 0.5 },
        },
      },
    ];
  });

  const layout = createMemo<PlotlyLayout>(() => {
    const area = props.explorer.area();
    const east = eastOf(area);
    const middle = ((area.south + area.north) / 2) * (Math.PI / 180);
    const wide = (east - area.west) * KM_PER_DEGREE * Math.cos(middle);
    const tall = (area.north - area.south) * KM_PER_DEGREE;
    const longest = Math.max(wide, tall);
    const axis = {
      ...AXIS,
      backgroundcolor: "rgba(0,0,0,0)",
      showbackground: false,
      ticksuffix: "°",
    };
    return {
      ...BASE_LAYOUT,
      margin: { l: 0, r: 0, t: 0, b: 0 },
      uirevision: `${area.west} ${area.east} ${area.south} ${area.north}`,
      scene: {
        xaxis: { ...axis, range: [area.west, east], title: { text: "" } },
        yaxis: { ...axis, range: [area.south, area.north], title: { text: "" } },
        zaxis: {
          ...axis,
          ticksuffix: "",
          range: [-MAX_DEPTH, 0],
          tickvals: [0, -100, -200, -300, -400, -500, -600, -700],
          ticktext: ["0", "100", "200", "300", "400", "500", "600", "700 km"],
          title: { text: "" },
          gridcolor: RULE,
        },
        aspectmode: "manual",
        aspectratio: { x: wide / longest, y: tall / longest, z: DEPTH_SHARE },
        camera: {
          eye: area.eye ?? { x: 1.4, y: -1.4, z: 0.6 },
          center: { x: 0, y: 0, z: -0.12 },
        },
      },
    };
  });

  return (
    <Plot
      id="slab"
      data={data()}
      layout={layout()}
      config={{ displayModeBar: false }}
      style={{ width: "100%", height: "100%" }}
    />
  );
};
