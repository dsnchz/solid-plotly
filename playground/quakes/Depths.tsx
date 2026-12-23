import { createMemo } from "solid-js";

import type { PlotlyData, PlotlyLayout } from "../../src";
import { DEPTH, MAX_DEPTH } from "./catalog";
import { DEPTH_BIN, DEPTH_BINS, type Explorer } from "./explorer";
import { Plot } from "./plotly";
import { AXIS, BASE_LAYOUT, depthColor, INK, RULE } from "./theme";

const MIDDLES = Array.from({ length: DEPTH_BINS }, (_, k) => k * DEPTH_BIN + DEPTH_BIN / 2);
const COLORS = MIDDLES.map(depthColor);

/**
 * How deep the quakes are, in the world and in the area. Most are shallow; the deep ones are
 * inside a sinking plate. Click a band to look at those depths only.
 */
export const Depths = (props: { readonly explorer: Explorer }) => {
  const data = createMemo<PlotlyData[]>(() => {
    const mask = props.explorer.inArea();
    const world = new Array<number>(DEPTH_BINS).fill(0);
    const area = new Array<number>(DEPTH_BINS).fill(0);
    for (const i of props.explorer.allDepths()) {
      const bin = Math.min(DEPTH_BINS - 1, Math.floor(DEPTH[i]! / DEPTH_BIN));
      world[bin]!++;
      if (mask[i]) area[bin]!++;
    }
    const band = props.explorer.depths();
    return [
      {
        type: "bar",
        orientation: "h",
        x: world.map((n) => n || null),
        y: MIDDLES,
        marker: { color: RULE },
        hovertemplate: "%{x} in the world<extra></extra>",
      },
      {
        type: "bar",
        orientation: "h",
        x: area.map((n) => n || null),
        y: MIDDLES,
        marker: {
          color: COLORS,
          line: {
            color: INK,
            width: MIDDLES.map((middle) => (band && middle > band[0] && middle < band[1] ? 2 : 0)),
          },
        },
        hovertemplate: "%{x} in the area<extra></extra>",
      },
    ];
  });

  const layout: PlotlyLayout = {
    ...BASE_LAYOUT,
    margin: { l: 44, r: 10, t: 8, b: 30 },
    barmode: "overlay",
    bargap: 0.08,
    xaxis: { ...AXIS, type: "log", fixedrange: true, dtick: 1 },
    yaxis: {
      ...AXIS,
      autorange: false,
      range: [MAX_DEPTH, 0],
      fixedrange: true,
      tickvals: [0, 100, 200, 300, 400, 500, 600, 700],
      ticksuffix: " km",
    },
  };

  return (
    <Plot
      id="depths"
      data={data()}
      layout={layout}
      config={{ displayModeBar: false }}
      style={{ width: "100%", height: "100%" }}
      onClick={(event) => {
        const middle = Number(event.points[0]?.y);
        if (Number.isNaN(middle)) return;
        const band = [middle - DEPTH_BIN / 2, middle + DEPTH_BIN / 2] as const;
        props.explorer.setDepths((current) => (current?.[0] === band[0] ? null : band));
      }}
    />
  );
};
