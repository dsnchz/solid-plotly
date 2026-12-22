import type { PlotlyHTMLElement } from "plotly.js-dist-min";

import {
  createPlotComponent,
  type PlotlyData,
  type PlotlyFigure,
  type PlotlyLayout,
} from "../../src";
import { Plot } from "../components/Plot";

// A Plot component that loads Plotly.js when its first plot draws.
const LazyPlot = createPlotComponent(() => import("plotly.js-dist-min"));

const DATA: PlotlyData[] = [
  {
    x: ["Jan", "Feb", "Mar", "Apr", "May"],
    y: [20, 14, 23, 25, 22],
    type: "bar",
    marker: { color: "rgba(55, 128, 191, 0.7)" },
  },
];

const LAYOUT: PlotlyLayout = {
  width: 600,
  height: 400,
  title: { text: "Factory Pattern Example" },
  xaxis: { title: { text: "Month" } },
  yaxis: { title: { text: "Sales" } },
};

const LAZY_DATA: PlotlyData[] = [
  {
    x: ["Jan", "Feb", "Mar", "Apr", "May"],
    y: [8, 12, 10, 15, 18],
    type: "scatter",
    mode: "lines+markers",
    marker: { color: "rgba(219, 64, 82, 0.8)", size: 10 },
  },
];

const LAZY_LAYOUT: PlotlyLayout = {
  width: 600,
  height: 400,
  title: { text: "Loaded On Demand" },
  xaxis: { title: { text: "Month" } },
  yaxis: { title: { text: "Signups" } },
};

const MODULE_CODE = `import Plotly from "plotly.js-dist-min";
import { createPlotComponent } from "@dschz/solid-plotly";

// Create your Plot component locally
const Plot = createPlotComponent(Plotly);

// Use it in your component
export default function MyComponent() {
  return <Plot data={data} layout={layout} />;
}`;

const LOADER_CODE = `import { createPlotComponent } from "@dschz/solid-plotly";

// Plotly.js is imported when the first plot draws, in the browser only
const Plot = createPlotComponent(() => import("plotly.js-dist-min"));`;

export const FactoryExample = () => {
  return (
    <div class="p-4">
      <h1 class="text-2xl font-bold mb-4">Factory Pattern Example</h1>
      <p class="mb-4 text-gray-600">
        This example shows how to use the factory pattern to create a Plot component with a custom
        Plotly bundle, either a module you import or a loader that imports it on demand.
      </p>

      <div class="mb-6 p-4 bg-gray-100 rounded">
        <h3 class="font-semibold mb-2">With a Plotly module:</h3>
        <pre class="text-sm bg-white p-3 rounded border overflow-x-auto">{MODULE_CODE}</pre>
      </div>

      <div class="mb-4 p-4 bg-blue-50 rounded">
        <h3 class="font-semibold mb-2">Benefits of the Factory Pattern:</h3>
        <ul class="list-disc list-inside space-y-1 text-sm">
          <li>Choose your own Plotly bundle (full, basic, minimal, etc.)</li>
          <li>Tree-shake unused Plotly modules for smaller bundle size</li>
          <li>Use different Plotly versions in different parts of your app</li>
          <li>No dependency on a specific Plotly version in the library</li>
        </ul>
      </div>

      <Plot
        id="factory-module-plot"
        data={DATA}
        layout={LAYOUT}
        config={{ displayModeBar: true }}
        onInitialized={(figure: PlotlyFigure, graphDiv: PlotlyHTMLElement) => {
          console.log("Plot initialized:", figure, graphDiv);
        }}
        onUpdate={(figure: PlotlyFigure, graphDiv: PlotlyHTMLElement) => {
          console.log("Plot updated:", figure, graphDiv);
        }}
      />

      <div class="mt-8 mb-6 p-4 bg-gray-100 rounded">
        <h3 class="font-semibold mb-2">With a loader:</h3>
        <pre class="text-sm bg-white p-3 rounded border overflow-x-auto">{LOADER_CODE}</pre>
        <p class="mt-2 text-sm text-gray-600">
          The plot below is rendered by a component created this way. Loading Plotly.js on demand
          also keeps it out of a server bundle.
        </p>
      </div>

      <LazyPlot
        id="factory-loader-plot"
        data={LAZY_DATA}
        layout={LAZY_LAYOUT}
        config={{ displayModeBar: true }}
        onInitialized={(figure: PlotlyFigure) => {
          console.log("Lazy plot initialized:", figure);
        }}
      />
    </div>
  );
};
