import { renderToStream, renderToString } from "@solidjs/web";
import { createMemo } from "solid-js";
import { describe, expect, test, vi } from "vitest";

import { createPlotComponent, type PlotlyData } from "../index";

const fakePlotly = () => ({
  newPlot: vi.fn(async () => {}),
  react: vi.fn(async () => {}),
  purge: vi.fn(),
  relayout: vi.fn(async () => {}),
});

describe("server rendering", () => {
  test("renders the container without drawing a plot", () => {
    const Plotly = fakePlotly();
    const Plot = createPlotComponent(Plotly);

    const html = renderToString(() => (
      <Plot
        id="server"
        class="plot"
        data={[{ type: "scatter", y: [1] }]}
        layout={{ title: { text: "Server" } }}
        // Props are read on the server, but not serialized: functions are fine.
        onClick={() => {}}
        onInitialized={() => {}}
      />
    ));

    expect(html).toContain('id="server"');
    expect(html).toContain('class="plot"');
    expect(html).toContain("display:inline-block");
    expect(Plotly.newPlot).not.toHaveBeenCalled();
  });

  test("never asks for a Plotly that is loaded on demand", () => {
    // Plotly.js does not load outside a browser: on the server, the loader must stay untouched.
    const loader = vi.fn(async () => fakePlotly());
    const Plot = createPlotComponent(loader);

    const html = renderToString(() => <Plot data={[{ type: "scatter", y: [1] }]} />);

    expect(html).toContain('id="solid-plotly"');
    expect(loader).not.toHaveBeenCalled();
  });

  test("a streamed render waits for async data and serializes them once", async () => {
    const Plot = createPlotComponent(fakePlotly());
    const request = Promise.withResolvers<PlotlyData[]>();
    const App = () => {
      const data = createMemo(() => request.promise);
      return <Plot class="plot" data={data()} />;
    };

    const rendered = Promise.withResolvers<string>();
    let html = "";
    renderToStream(() => <App />).pipe({
      write: (chunk: string) => (html += chunk),
      end: () => rendered.resolve(html),
    });
    request.resolve([{ type: "scatter", y: [4, 8, 15] }]);
    await rendered.promise;

    expect(html).toContain('class="plot"');
    // The app's own memo carries the data to the client; the plot adds no copy of it.
    expect(html.split("[4,8,15]")).toHaveLength(2);
  });
});
