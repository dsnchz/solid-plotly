import { createMemo } from "solid-js";

import type { PlotlyData, PlotlyLayout } from "../../src";
import { dateOf, hourOf, HOURS, LABEL, MAG, SPAN } from "./catalog";
import type { Explorer } from "./explorer";
import { Plot } from "./plotly";
import { AXIS, BASE_LAYOUT, INK, RED, RULE } from "./theme";

const WEEK = 24 * 7;
const WEEKS = Math.ceil(SPAN[1] / WEEK);
/** The middle of each week, as Plotly reads dates. */
const WEEK_DATES = Array.from({ length: WEEKS }, (_, w) =>
  dateOf(w * WEEK + WEEK / 2).toISOString(),
);
const FULL: [string, string] = [dateOf(SPAN[0]).toISOString(), dateOf(SPAN[1]).toISOString()];
/** From this magnitude up, a quake gets a mark of its own above the bars. */
const MAJOR = 7;

/** A relayout's new x range, or `null` for "all of it", or nothing for another change. */
const rangeIn = (event: Record<string, unknown>) => {
  if (event["xaxis.autorange"]) return null;
  const range = (event["xaxis.range"] as unknown[] | undefined) ?? [
    event["xaxis.range[0]"],
    event["xaxis.range[1]"],
  ];
  if (range[0] === undefined || range[1] === undefined) return undefined;
  return [
    Math.max(SPAN[0], hourOf(range[0] as string)),
    Math.min(SPAN[1], hourOf(range[1] as string)),
  ] as const;
};

/**
 * Ten years, week by week: the world's quakes and the area's. Drag across it to look at part of
 * the decade everywhere; double-click for all of it.
 */
export const Timeline = (props: { readonly explorer: Explorer }) => {
  const data = createMemo<PlotlyData[]>(() => {
    const mask = props.explorer.inArea();
    const world = new Array<number>(WEEKS).fill(0);
    const area = new Array<number>(WEEKS).fill(0);
    const major: number[] = [];
    for (const i of props.explorer.allTime()) {
      const week = Math.min(WEEKS - 1, Math.floor(HOURS[i]! / WEEK));
      world[week]!++;
      if (mask[i]) area[week]!++;
      if (MAG[i]! >= MAJOR) major.push(i);
    }
    return [
      { type: "bar", x: WEEK_DATES, y: world, marker: { color: RULE }, hoverinfo: "skip" },
      {
        type: "bar",
        x: WEEK_DATES,
        y: area,
        marker: { color: RED },
        hovertemplate: "Week of %{x|%b %d, %Y}: %{y} in the area<extra></extra>",
      },
      {
        type: "scatter",
        mode: "markers",
        yaxis: "y2",
        x: major.map((i) => dateOf(HOURS[i]!).toISOString()),
        y: major.map((i) => MAG[i]!),
        text: major.map((i) => LABEL[i]!),
        hovertemplate: "%{text}<extra></extra>",
        marker: {
          symbol: "diamond",
          size: major.map((i) => 5 + (MAG[i]! - MAJOR) * 6),
          color: major.map((i) => (mask[i] ? RED : INK)),
          line: { color: "#fff", width: 0.5 },
        },
      },
    ];
  });

  const layout = createMemo<PlotlyLayout>(() => {
    const zoom = props.explorer.zoom();
    const replay = props.explorer.replay();
    const [from, to] = props.explorer.time();
    return {
      ...BASE_LAYOUT,
      margin: { l: 44, r: 44, t: 8, b: 26 },
      barmode: "overlay",
      bargap: 0,
      dragmode: "zoom",
      xaxis: {
        ...AXIS,
        type: "date",
        range: zoom ? [dateOf(zoom[0]).toISOString(), dateOf(zoom[1]).toISOString()] : FULL,
      },
      yaxis: { ...AXIS, fixedrange: true, title: { text: "a week", font: { size: 11 } } },
      yaxis2: {
        ...AXIS,
        overlaying: "y",
        side: "right",
        range: [6.8, 9.1],
        tickvals: [7, 8, 9],
        fixedrange: true,
        showgrid: false,
        title: { text: "M7+", font: { size: 11 } },
      },
      shapes:
        replay === null
          ? []
          : [
              {
                type: "rect",
                xref: "x",
                yref: "paper",
                x0: dateOf(from).toISOString(),
                x1: dateOf(to).toISOString(),
                y0: 0,
                y1: 1,
                fillcolor: RED,
                opacity: 0.12,
                line: { width: 0 },
              },
            ],
    };
  });

  return (
    <Plot
      id="timeline"
      data={data()}
      layout={layout()}
      config={{ displayModeBar: false, doubleClick: "autosize" }}
      style={{ width: "100%", height: "100%" }}
      onRelayout={(event) => {
        const range = rangeIn(event as Record<string, unknown>);
        if (range !== undefined) props.explorer.setZoom(range);
      }}
    />
  );
};
