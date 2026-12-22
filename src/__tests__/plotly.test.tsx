import { render, waitFor } from "@solidjs/testing-library";
import Plotly, { type PlotlyHTMLElement } from "plotly.js-dist-min";
import { createMemo, createSignal, flush } from "solid-js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import {
  type BeforePlotArguments,
  createPlotComponent,
  type PlotlyData,
  type PlotlyFigure,
  type PlotlyFrame,
} from "../index";
import { stubResizeObserver } from "./harness";

const SIZE = { width: 400, height: 300 };

const line = (...y: number[]): PlotlyData[] => [{ type: "scatter", mode: "lines", y }];

const traces = (container: HTMLElement) => container.querySelectorAll(".scatterlayer .trace");

const title = (container: HTMLElement) => container.querySelector(".gtitle")?.textContent;

let observers: ReturnType<typeof stubResizeObserver>;

beforeEach(() => {
  observers = stubResizeObserver();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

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

  test("resizes with its container", async () => {
    const Plot = createPlotComponent(Plotly);
    const onInitialized = vi.fn();
    const onResize = vi.fn();
    const onAutoSize = vi.fn();
    const onError = vi.fn();

    render(() => (
      <Plot
        data={line(1, 2)}
        onInitialized={onInitialized}
        onResize={onResize}
        onAutoSize={onAutoSize}
        onError={onError}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));

    // The component's observer is the last one: from 4.2, Plotly observes a responsive plot too.
    observers.at(-1)!.notify(640, 480);

    expect(onResize).toHaveBeenCalledTimes(1);
    // Plotly's resize is its own relayout with `autosize`, a moment later.
    await waitFor(() => expect(onAutoSize).toHaveBeenCalled());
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
