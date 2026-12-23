import { affects, createMemo, Errored, isPending, Loading, onSettled, refresh } from "solid-js";

import type { PlotlyData, PlotlyLayout } from "../../src";
import { areaNear, MAX_DEPTH } from "./catalog";
import type { Explorer } from "./explorer";
import { Plot } from "./plotly";
import { AXIS, BASE_LAYOUT, DEPTH_SCALE, INK, sizeOf } from "./theme";

const FEED = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson";
const EVERY = 5 * 60_000;

type Feature = {
  readonly properties: { readonly mag: number; readonly place: string; readonly time: number };
  readonly geometry: { readonly coordinates: readonly [number, number, number] };
};

type Week = {
  readonly generated: number;
  readonly quakes: readonly {
    readonly mag: number;
    readonly place: string;
    readonly time: number;
    readonly lon: number;
    readonly lat: number;
    readonly depth: number;
  }[];
};

const fetchWeek = async (): Promise<Week> => {
  const response = await fetch(FEED);
  if (!response.ok) throw new Error(`USGS answered ${response.status} ${response.statusText}`);
  const json = (await response.json()) as {
    readonly metadata: { readonly generated: number };
    readonly features: readonly Feature[];
  };
  return {
    generated: json.metadata.generated,
    quakes: json.features.map(({ properties, geometry: { coordinates } }) => ({
      mag: properties.mag,
      place: properties.place,
      time: properties.time,
      lon: coordinates[0],
      lat: coordinates[1],
      depth: coordinates[2],
    })),
  };
};

const LAYOUT: PlotlyLayout = {
  ...BASE_LAYOUT,
  margin: { l: 30, r: 10, t: 8, b: 30 },
  xaxis: { ...AXIS, type: "date", fixedrange: true },
  yaxis: { ...AXIS, fixedrange: true, range: [4.3, 8] },
};

const clock = (time: number) =>
  new Date(time).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

/**
 * This week's quakes, straight from the USGS feed: an async memo handed to the plot as it is,
 * refreshed every five minutes. Click one to look at the area round it.
 */
export const Live = (props: { readonly explorer: Explorer }) => {
  const week = createMemo(fetchWeek);

  onSettled(() => {
    const timer = setInterval(() => refresh(week), EVERY);
    return () => clearInterval(timer);
  });

  const data = createMemo<PlotlyData[]>(() => {
    const quakes = week().quakes;
    return [
      {
        type: "scatter",
        mode: "markers",
        x: quakes.map((q) => new Date(q.time).toISOString()),
        y: quakes.map((q) => q.mag),
        customdata: quakes.map((_, k) => k),
        text: quakes.map(
          (q) => `<b>M${q.mag.toFixed(1)}</b> · ${Math.round(q.depth)} km deep<br>${q.place}`,
        ),
        hovertemplate: "%{text}<br>%{x|%a %H:%M}<extra></extra>",
        marker: {
          size: quakes.map((q) => sizeOf(Math.max(q.mag, 5))),
          color: quakes.map((q) => q.depth),
          cmin: 0,
          cmax: MAX_DEPTH,
          colorscale: DEPTH_SCALE,
          line: { color: INK, width: 0.5 },
        },
      },
    ];
  });

  return (
    <Errored
      fallback={(error, retry) => (
        <div class="live-error">
          <p>The USGS feed did not answer: {(error() as Error).message}</p>
          <button type="button" onClick={() => retry()}>
            Try again
          </button>
        </div>
      )}
    >
      <p class="live-status">
        {/* Reading the week waits for its first answer: <Loading> covers that one, and
          `isPending` every refresh after it. */}
        <Loading fallback="Asking USGS…">
          {week().quakes.length} quakes of M4.5 and up · updated {clock(week().generated)}
          <button
            type="button"
            class="link"
            disabled={isPending(() => week())}
            onClick={() => {
              affects(week);
              refresh(week);
            }}
          >
            {isPending(() => week()) ? "Refreshing…" : "Refresh"}
          </button>
        </Loading>
      </p>
      <div class="live-plot">
        <Plot
          id="live"
          data={data()}
          layout={LAYOUT}
          config={{ displayModeBar: false }}
          style={{ width: "100%", height: "100%" }}
          onClick={(event) => {
            const k = event.points[0]?.customdata;
            const quake = typeof k === "number" ? week().quakes[k] : undefined;
            if (quake) props.explorer.setArea(areaNear(quake.place, quake.lon, quake.lat));
          }}
        />
      </div>
    </Errored>
  );
};
