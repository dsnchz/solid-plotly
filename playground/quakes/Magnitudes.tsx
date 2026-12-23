import { createMemo } from "solid-js";

import type { PlotlyData, PlotlyLayout } from "../../src";
import { bValue, type Fit, MAG } from "./catalog";
import { type Explorer, sameList } from "./explorer";
import { Plot } from "./plotly";
import { AXIS, BASE_LAYOUT, RED, RULE } from "./theme";

/** The catalog is complete from magnitude 5: the fit starts there. */
export const COMPLETE = 5;
const BINS = Array.from({ length: 40 }, (_, k) => Math.round(COMPLETE * 10 + k) / 10);

/** The area's b-value: how much rarer each step up in magnitude is there. */
export const createBValue = (explorer: Explorer) =>
  createMemo(() =>
    bValue(
      explorer.allMagnitudes().map((i) => MAG[i]!),
      COMPLETE,
    ),
  );

/**
 * The area's magnitudes, with Gutenberg and Richter's law fitted to them: ten times fewer quakes
 * for each step up, give or take the b-value. Click a bar to leave out the quakes below it.
 */
export const Magnitudes = (props: {
  readonly explorer: Explorer;
  readonly fit: Fit | undefined;
}) => {
  const counts = createMemo(
    () => {
      const counts = new Array<number>(BINS.length).fill(0);
      for (const i of props.explorer.allMagnitudes()) {
        counts[Math.min(BINS.length - 1, Math.round((MAG[i]! - COMPLETE) * 10))]!++;
      }
      return counts;
    },
    { equals: sameList },
  );

  const data = createMemo<PlotlyData[]>(() => {
    const perBin = counts();
    const min = props.explorer.minMag();
    let atLeast = perBin.reduce((sum, n) => sum + n, 0);
    const cumulative = perBin.map((n) => {
      const here = atLeast;
      atLeast -= n;
      return here || null;
    });
    const last = BINS[perBin.findLastIndex((n) => n > 0)] ?? COMPLETE;
    const traces: PlotlyData[] = [
      {
        type: "bar",
        x: BINS,
        y: perBin.map((n) => n || null),
        marker: { color: BINS.map((m) => (m >= min - 0.01 ? "#5d5347" : RULE)) },
        hovertemplate: "M%{x:.1f}: %{y}<extra></extra>",
      },
      {
        type: "scatter",
        mode: "markers",
        x: BINS,
        y: cumulative,
        marker: { color: RED, size: 5 },
        hovertemplate: "M%{x:.1f} and up: %{y}<extra></extra>",
      },
    ];
    if (props.fit) {
      const { a, b } = props.fit;
      traces.push({
        type: "scatter",
        mode: "lines",
        x: [COMPLETE, last],
        y: [10 ** (a - b * COMPLETE), 10 ** (a - b * last)],
        line: { color: RED, width: 1.5, dash: "dash" },
        hoverinfo: "skip",
      });
    }
    return traces;
  });

  const layout: PlotlyLayout = {
    ...BASE_LAYOUT,
    margin: { l: 40, r: 10, t: 8, b: 30 },
    bargap: 0.12,
    xaxis: { ...AXIS, dtick: 0.5, fixedrange: true, range: [4.9, 9] },
    yaxis: { ...AXIS, type: "log", fixedrange: true, dtick: 1 },
  };

  return (
    <Plot
      id="magnitudes"
      data={data()}
      layout={layout}
      config={{ displayModeBar: false }}
      style={{ width: "100%", height: "100%" }}
      onClick={(event) => {
        const point = event.points[0];
        if (point?.curveNumber !== 0) return;
        const m = Number(point.x);
        props.explorer.setMinMag((min) => (Math.abs(min - m) < 0.01 ? COMPLETE : m));
      }}
    />
  );
};
