import { render, waitFor } from "@solidjs/testing-library";
import Plotly, { type PlotlyHTMLElement } from "plotly.js-dist-min";
import { createMemo, createSignal, flush } from "solid-js";
import { describe, expect, test, vi } from "vitest";

import {
  type BeforePlotArguments,
  createPlotComponent,
  type PlotlyData,
  type PlotlyFigure,
  type PlotlyFrame,
  type PlotlyLayout,
} from "../index";
import { settled } from "./harness";

const SIZE = { width: 400, height: 300 };

const line = (...y: number[]): PlotlyData[] => [{ type: "scatter", mode: "lines", y }];

const traces = (container: HTMLElement) => container.querySelectorAll(".scatterlayer .trace");

const title = (container: HTMLElement) => container.querySelector(".gtitle")?.textContent;

type Ranged = PlotlyHTMLElement & {
  readonly _fullLayout: { readonly xaxis: { readonly range: number[] } };
};

/** The x range the plot is drawn with. */
const xRange = (plot: PlotlyHTMLElement) => (plot as Ranged)._fullLayout.xaxis.range;

// The real library, not a fake: CI runs this against the oldest supported Plotly.js too.
describe("with real Plotly.js", () => {
  test("draws, updates and purges a plot", async () => {
    const Plot = createPlotComponent(Plotly);
    const [text, setText] = createSignal("First");
    const [data, setData] = createSignal(line(1, 2, 3));
    const onInitialized = vi.fn<(figure: PlotlyFigure, element: PlotlyHTMLElement) => void>();
    const onUpdate = vi.fn<(figure: PlotlyFigure, element: PlotlyHTMLElement) => void>();
    const onPurge = vi.fn<(figure: PlotlyFigure) => void>();

    const { container, unmount } = render(() => (
      <Plot
        data={data()}
        layout={{ ...SIZE, title: { text: text() } }}
        useResize={false}
        onInitialized={onInitialized}
        onUpdate={onUpdate}
        onPurge={onPurge}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));
    const plot = container.firstElementChild as HTMLElement;

    expect(plot.querySelector("svg.main-svg")).toBeInTheDocument();
    expect(title(plot)).toBe("First");
    expect(traces(plot)).toHaveLength(1);
    expect(onInitialized.mock.calls[0]![0].data).toEqual(line(1, 2, 3));
    expect(onInitialized.mock.calls[0]![1]).toBe(plot);

    setText("Second");
    setData([...line(4, 5), ...line(6, 7)]);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));

    expect(title(plot)).toBe("Second");
    expect(traces(plot)).toHaveLength(2);

    unmount();

    // The figure as it was, then nothing left of the plot.
    expect(onPurge.mock.calls[0]![0].data).toHaveLength(2);
    expect(plot.innerHTML).toBe("");
    expect(plot).not.toHaveProperty("data");
  });

  test("Plotly's events reach the handlers", async () => {
    const Plot = createPlotComponent(Plotly);
    const onRelayout = vi.fn();
    const onAfterPlot = vi.fn();
    let plot!: PlotlyHTMLElement;

    render(() => (
      <Plot
        data={line(1, 2)}
        layout={SIZE}
        useResize={false}
        onRelayout={onRelayout}
        onAfterPlot={onAfterPlot}
        onInitialized={(_, element) => (plot = element)}
      />
    ));
    await waitFor(() => expect(plot).toBeDefined());

    await Plotly.relayout(plot, { showlegend: false });

    expect(onRelayout).toHaveBeenCalledWith({ showlegend: false });
    expect(onAfterPlot).toHaveBeenCalled();
  });

  test("a figure changed in the plot comes back through onUpdate, and is not drawn again", async () => {
    const Plot = createPlotComponent(Plotly);
    const [layout, setLayout] = createSignal<PlotlyLayout>({ ...SIZE, title: { text: "Zoom" } });
    let stored: PlotlyLayout | undefined;
    const onReact = vi.fn();
    const onUpdate = vi.fn<(figure: PlotlyFigure) => void>();
    let plot!: PlotlyHTMLElement;

    render(() => (
      <Plot
        data={line(1, 2, 3)}
        layout={layout()}
        onInitialized={(_, element) => (plot = element)}
        onReact={onReact}
        // The figure kept in state, as an app that follows the user's zoom does.
        onUpdate={(figure) => {
          onUpdate(figure);
          stored = figure.layout;
          setLayout(figure.layout);
        }}
      />
    ));
    await waitFor(() => expect(plot).toBeDefined());

    // What a zoom does.
    await Plotly.relayout(plot, { "xaxis.range": [0, 1] });
    await settled();

    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate.mock.calls[0]![0].layout.xaxis?.range).toEqual([0, 1]);
    expect(stored?.xaxis?.range).toEqual([0, 1]);
    // The plot shows that figure already: it is not handed to Plotly again.
    expect(onReact).not.toHaveBeenCalled();
  });

  test("a copy of the figure the plot holds, given back as props, is drawn once and no more", async () => {
    const Plot = createPlotComponent(Plotly);
    const [layout, setLayout] = createSignal<PlotlyLayout>({ ...SIZE, title: { text: "Zoom" } });
    const onReact = vi.fn();
    const onUpdate = vi.fn();
    let plot!: PlotlyHTMLElement;

    render(() => (
      <Plot
        data={line(1, 2, 3)}
        layout={layout()}
        onInitialized={(_, element) => (plot = element)}
        onReact={onReact}
        onUpdate={(figure) => {
          onUpdate();
          setLayout({ ...figure.layout });
        }}
      />
    ));
    await waitFor(() => expect(plot).toBeDefined());

    await Plotly.relayout(plot, { "xaxis.range": [0, 1] });
    // The copy says more than the layout passed before (the range, for one): it is drawn. The
    // copy of that says the same, and there it ends.
    await waitFor(() => expect(onReact).toHaveBeenCalledTimes(1));
    // Time for more draws than one, were there any to come.
    for (let turn = 0; turn < 10; turn++) await settled();

    expect(onReact).toHaveBeenCalledTimes(1);
    expect(onUpdate).toHaveBeenCalledTimes(2);
    expect(xRange(plot)).toEqual([0, 1]);
  });

  test("an axis range from the props is relayouted, and the layout passed in stays untouched", async () => {
    const Plot = createPlotComponent(Plotly);
    const first: PlotlyLayout = { ...SIZE, title: { text: "Ranges" }, xaxis: { range: [0, 2] } };
    const [layout, setLayout] = createSignal(first);
    const onReact = vi.fn();
    const onRelayout = vi.fn();
    const onUpdate = vi.fn();
    let plot!: PlotlyHTMLElement;

    render(() => (
      <Plot
        data={line(1, 2, 3)}
        layout={layout()}
        onInitialized={(_, element) => (plot = element)}
        onReact={onReact}
        onRelayout={onRelayout}
        onUpdate={onUpdate}
      />
    ));
    await waitFor(() => expect(plot).toBeDefined());
    expect(xRange(plot)).toEqual([0, 2]);

    setLayout({ ...SIZE, title: { text: "Ranges" }, xaxis: { range: [0.5, 1.5] } });
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));

    expect(xRange(plot)).toEqual([0.5, 1.5]);
    // Not a redraw, and not a relayout the app is told about: it asked for it.
    expect(onReact).not.toHaveBeenCalled();
    expect(onRelayout).not.toHaveBeenCalled();
    // Plotly writes the type of an axis, and whether it ranges itself, into the layout it
    // draws. That layout is its own.
    expect(first).toStrictEqual({ ...SIZE, title: { text: "Ranges" }, xaxis: { range: [0, 2] } });

    // Back to ranging itself when the range goes.
    setLayout({ ...SIZE, title: { text: "Ranges" } });
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(2));
    expect(xRange(plot)).not.toEqual([0.5, 1.5]);
    expect(onReact).not.toHaveBeenCalled();
  });

  test("the range the user zoomed to survives a change of data", async () => {
    const Plot = createPlotComponent(Plotly);
    const [data, setData] = createSignal(line(1, 2, 3));
    const onUpdate = vi.fn();
    let plot!: PlotlyHTMLElement;

    render(() => (
      <Plot
        data={data()}
        // A new object on every change, which says the same each time.
        layout={{ ...SIZE, title: { text: `Zoom ${data().length * 0}` } }}
        onInitialized={(_, element) => (plot = element)}
        onUpdate={onUpdate}
      />
    ));
    await waitFor(() => expect(plot).toBeDefined());

    await Plotly.relayout(plot, { "xaxis.range": [0.5, 1.5] });
    setData(line(3, 2, 1));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(2));

    expect(traces(plot)).toHaveLength(1);
    expect(xRange(plot)).toEqual([0.5, 1.5]);
  });

  test("onBeforePlot receives the arguments of the draw, in one array", async () => {
    const Plot = createPlotComponent(Plotly);
    const [data, setData] = createSignal(line(1, 2));
    const onBeforePlot = vi.fn<(args: BeforePlotArguments) => void>();
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    render(() => (
      <Plot
        data={data()}
        layout={SIZE}
        useResize={false}
        onBeforePlot={onBeforePlot}
        onInitialized={onInitialized}
        onUpdate={onUpdate}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));
    // Listeners are attached once the plot exists: the first draw is not reported.
    expect(onBeforePlot).not.toHaveBeenCalled();

    setData(line(3, 4));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));

    expect(onBeforePlot).toHaveBeenCalled();
    expect(onBeforePlot.mock.calls[0]![0]).toHaveLength(3);
  });

  test("async data: the frame first, then the traces in the same plot", async () => {
    const Plot = createPlotComponent(Plotly);
    const pending = Promise.withResolvers<PlotlyData[]>();
    const data = createMemo(() => pending.promise);
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    const { container } = render(() => (
      <Plot
        data={data()}
        layout={{ ...SIZE, title: { text: "Async" } }}
        useResize={false}
        onInitialized={onInitialized}
        onUpdate={onUpdate}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));
    const plot = container.firstElementChild as HTMLElement;
    const svg = plot.querySelector("svg.main-svg");

    expect(title(plot)).toBe("Async");
    expect(traces(plot)).toHaveLength(0);

    pending.resolve(line(1, 2, 3));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));

    expect(traces(plot)).toHaveLength(1);
    // Updated in place.
    expect(plot.querySelector("svg.main-svg")).toBe(svg);
  });

  test("frames reach Plotly", async () => {
    const Plot = createPlotComponent(Plotly);
    const frames = [
      { name: "one", data: line(1, 2) },
      { name: "two", data: line(2, 1) },
    ] as PlotlyFrame[];
    const onInitialized = vi.fn<(figure: PlotlyFigure) => void>();

    render(() => (
      <Plot
        data={line(0, 0)}
        layout={SIZE}
        frames={frames}
        useResize={false}
        onInitialized={onInitialized}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));

    expect(onInitialized.mock.calls[0]![0].frames.map((frame) => frame.name)).toEqual([
      "one",
      "two",
    ]);
  });

  test("frames survive a config change, and go when the prop does", async () => {
    const Plot = createPlotComponent(Plotly);
    const all = [
      { name: "one", data: line(1, 2) },
      { name: "two", data: line(2, 1) },
    ] as PlotlyFrame[];
    const [frames, setFrames] = createSignal<PlotlyFrame[] | undefined>(all);
    const [config, setConfig] = createSignal({ displaylogo: true });
    const onInitialized = vi.fn();
    const onUpdate = vi.fn<(figure: PlotlyFigure) => void>();
    const onClick = vi.fn();
    let plot!: PlotlyHTMLElement & { emit(event: string): void };

    render(() => (
      <Plot
        data={line(0, 0)}
        layout={SIZE}
        config={config()}
        frames={frames()}
        useResize={false}
        onClick={onClick}
        onInitialized={(_, element) => {
          plot = element as typeof plot;
          onInitialized();
        }}
        onUpdate={onUpdate}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));

    // Plotly draws the plot anew for a new config, and on its own leaves the frames out.
    setConfig({ displaylogo: false });
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate.mock.calls[0]![0].frames.map((frame) => frame.name)).toEqual(["one", "two"]);
    // The handlers are still listening to the new plot, once each.
    plot.emit("plotly_click");
    expect(onClick).toHaveBeenCalledTimes(1);

    setFrames(undefined);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(2));
    expect(onUpdate.mock.calls[1]![0].frames).toEqual([]);
  });

  test("Plotly resizes a responsive plot, and onResize reports it", async () => {
    const Plot = createPlotComponent(Plotly);
    const onInitialized = vi.fn();
    const onResize = vi.fn();
    const onUpdate = vi.fn();
    const onError = vi.fn();

    render(() => (
      <Plot
        data={line(1, 2)}
        onInitialized={onInitialized}
        onResize={onResize}
        onUpdate={onUpdate}
        onError={onError}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));

    // Where there is no ResizeObserver, as here, Plotly follows the window instead.
    window.dispatchEvent(new Event("resize"));

    // Its resize is a relayout of its own, a moment later.
    await waitFor(() => expect(onResize).toHaveBeenCalledTimes(1));
    expect(onUpdate).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  test("a Plotly loaded on demand draws the plot", async () => {
    const Plot = createPlotComponent(() => import("plotly.js-dist-min"));
    const [data, setData] = createSignal(line(1, 2));
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    const { container } = render(() => (
      <Plot
        data={data()}
        layout={SIZE}
        useResize={false}
        onInitialized={onInitialized}
        onUpdate={onUpdate}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));
    expect(traces(container)).toHaveLength(1);

    setData([...line(1), ...line(2)]);
    flush();
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(traces(container)).toHaveLength(2);
  });
});
