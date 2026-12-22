import type { PlotHoverEvent, PlotMouseEvent } from "plotly.js-dist-min";

import type { PlotlyData, PlotlyLayout } from "../../src";
import { Plot } from "../components/Plot";

const DATA: PlotlyData[] = [
  {
    x: [1, 2, 3, 4],
    y: [10, 11, 12, 13],
    type: "scatter",
    mode: "lines+markers",
    marker: { color: "red" },
  },
  {
    x: [2, 3, 4, 5],
    y: [16, 15, 14, 13],
    type: "scatter",
    mode: "lines+markers",
    marker: { color: "blue" },
  },
  {
    x: [1, 2, 3, 4],
    y: [12, 9, 15, 12],
    type: "bar",
  },
];

const LAYOUT: PlotlyLayout = {
  width: 600,
  height: 400,
  title: { text: "Basic Example" },
};

export const BasicExample = () => {
  return (
    <div class="p-4">
      <h1 class="text-2xl font-bold mb-4">Basic Example</h1>
      <Plot
        data={DATA}
        layout={LAYOUT}
        onClick={(event: PlotMouseEvent) => console.log("Clicked:", event)}
        onHover={(event: PlotHoverEvent) => console.log("Hovered:", event)}
      />
    </div>
  );
};
