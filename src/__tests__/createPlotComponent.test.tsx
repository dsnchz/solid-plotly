import { tryCatch } from "@dschz/try-catch";
import { render, waitFor } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { describe, expect, test, vi } from "vitest";

import { createPlotComponent, type PlotlyModule } from "../createPlotComponent";
import type { PlotlyData, PlotlyFigure, PlotlyFrame, PlotlyLayout } from "../types";
import { type Figure, figureOf, scatter, settled, setup, stubDisplay, stubFrames } from "./harness";

describe("drawing", () => {
  test("draws once, into a connected container, with resizing on by default", async () => {
    const { Plot, Plotly, connected } = setup();
    const onInitialized = vi.fn();

    const { container } = render(() => <Plot data={scatter(1, 2)} onInitialized={onInitialized} />);
    const plot = container.firstElementChild as HTMLDivElement;

    expect(plot.id).toBe("solid-plotly");
    expect(plot.style.position).toBe("relative");
    expect(plot.style.display).toBe("inline-block");

    // In the same pass as the render, and Plotly measures the container: it must be connected.
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);
    expect(Plotly.newPlot.mock.calls[0]).toStrictEqual([
      plot,
      {
        data: scatter(1, 2),
        layout: { autosize: true },
        config: { responsive: true },
        frames: undefined,
      },
    ]);
    expect(connected).toEqual([true]);

    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));
    await settled();
    // Drawn once: no update follows the first draw.
    expect(Plotly.react).not.toHaveBeenCalled();
    expect(Plotly.relayout).not.toHaveBeenCalled();
  });

  test("gives Plotly a layout of its own, and leaves the one it was passed as it is", () => {
    const { Plot, Plotly, drawn } = setup();
    const layout: PlotlyLayout = {
      title: { text: "Custom" },
      xaxis: { range: [0, 1] },
      shapes: [{ type: "line", x0: 1 }],
    };
    const config = { displayModeBar: false };
    // What Plotly does with a layout: it fills in what it works out, in place.
    Plotly.newPlot.mockImplementationOnce(async (container, figure) => {
      Object.assign(figure.layout.xaxis!, { type: "linear", autorange: false });
      return drawn(container, figure);
    });

    const { container } = render(() => (
      <Plot
        data={scatter(1)}
        layout={layout}
        config={config}
        id="custom-plot"
        class="custom-class"
        style={{ width: "500px", height: "300px" }}
        useResize={false}
      />
    ));
    const plot = container.firstElementChild as HTMLDivElement;

    expect(plot.id).toBe("custom-plot");
    expect(plot).toHaveClass("custom-class");
    // The style replaces the default one.
    expect(plot.style.cssText).toBe("width: 500px; height: 300px;");

    expect(layout).toStrictEqual({
      title: { text: "Custom" },
      xaxis: { range: [0, 1] },
      shapes: [{ type: "line", x0: 1 }],
    });
    expect(figureOf(Plotly.newPlot).layout.title).toStrictEqual({ text: "Custom" });
    expect(figureOf(Plotly.newPlot).layout.shapes).toStrictEqual([{ type: "line", x0: 1 }]);
    // Without resizing, nothing is added to the layout or the config.
    expect(figureOf(Plotly.newPlot).layout).not.toHaveProperty("autosize");
    expect(figureOf(Plotly.newPlot).config).toBe(config);
  });

  test("adds autosize and responsive to the layout and config it is given", () => {
    const { Plot, Plotly } = setup();

    render(() => (
      <Plot
        data={scatter(1)}
        layout={{ title: { text: "Test" } }}
        config={{ displaylogo: false }}
      />
    ));

    expect(figureOf(Plotly.newPlot).layout).toStrictEqual({
      title: { text: "Test" },
      autosize: true,
    });
    expect(figureOf(Plotly.newPlot).config).toStrictEqual({ displaylogo: false, responsive: true });
  });

  test("hands frames to Plotly, on the first draw and on updates", async () => {
    const { Plot, Plotly } = setup();
    const frame = (name: string) => ({ name, data: scatter(1) }) as PlotlyFrame;
    const [frames, setFrames] = createSignal([frame("a")]);
    const onInitialized = vi.fn<(figure: PlotlyFigure) => void>();

    render(() => <Plot data={scatter(1)} frames={frames()} onInitialized={onInitialized} />);
    expect(figureOf(Plotly.newPlot).frames).toEqual([frame("a")]);

    await waitFor(() => expect(onInitialized).toHaveBeenCalled());
    // The figure a callback receives carries the frames Plotly holds.
    expect(onInitialized.mock.calls[0]![0].frames).toEqual([frame("a")]);

    setFrames([frame("a"), frame("b")]);
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));
    expect(figureOf(Plotly.react).frames).toEqual([frame("a"), frame("b")]);
  });

  test("draws the frame when a caller without types leaves data out", () => {
    const { Plot, Plotly } = setup();

    render(() => (
      <>
        <Plot data={undefined as unknown as PlotlyData[]} />
        <Plot data={undefined as unknown as PlotlyData[]} />
      </>
    ));

    expect(figureOf(Plotly.newPlot).data).toEqual([]);
    // Each plot its own list: Plotly keeps the array as the plot's data, and adds traces to it.
    expect(figureOf(Plotly.newPlot, 1).data).not.toBe(figureOf(Plotly.newPlot).data);
  });

  test("frames that are taken away again are removed from the plot", async () => {
    const { Plot, Plotly } = setup();
    const frame = { name: "a", data: scatter(1) } as PlotlyFrame;
    const [frames, setFrames] = createSignal<PlotlyFrame[] | undefined>([frame]);
    const onInitialized = vi.fn();

    render(() => <Plot data={scatter(1)} frames={frames()} onInitialized={onInitialized} />);
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    setFrames(undefined);
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));

    // Handed no frames, Plotly keeps the ones it has; an empty list removes them.
    expect(figureOf(Plotly.react).frames).toEqual([]);
  });

  test("gives the container to every kind of ref", () => {
    const { Plot } = setup();
    let variable!: HTMLDivElement;
    const callback = vi.fn();

    const { container } = render(() => (
      <>
        <Plot data={scatter(1)} ref={variable} />
        <Plot data={scatter(1)} ref={callback} />
      </>
    ));

    expect(variable).toBe(container.children[0]);
    expect(callback).toHaveBeenCalledWith(container.children[1]);
  });
});

describe("updates", () => {
  test("a changed prop updates the plot in place, with every current prop", async () => {
    const { Plot, Plotly } = setup();
    const [data, setData] = createSignal(scatter(1));
    const [title, setTitle] = createSignal("First");
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    const { container } = render(() => (
      <Plot
        data={data()}
        layout={{ title: { text: title() } }}
        onInitialized={onInitialized}
        onUpdate={onUpdate}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    // Two writes in one tick are one update.
    setData(scatter(1, 2));
    setTitle("Second");
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));

    expect(Plotly.react).toHaveBeenCalledTimes(1);
    expect(Plotly.react.mock.calls[0]).toStrictEqual([
      container.firstElementChild,
      {
        data: scatter(1, 2),
        layout: { title: { text: "Second" }, autosize: true },
        config: { responsive: true },
        frames: undefined,
      },
    ]);
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);

    const [figure, element] = onUpdate.mock.calls[0]!;
    expect(figure.data).toEqual(scatter(1, 2));
    expect(element).toBe(container.firstElementChild);
    expect(onInitialized).toHaveBeenCalledTimes(1);
  });

  test("changes made while Plotly is drawing are drawn next, the latest only", async () => {
    const { Plot, Plotly, drawn } = setup();
    const first = Promise.withResolvers<undefined>();
    Plotly.newPlot.mockImplementationOnce(async (container, figure) => {
      await first.promise;
      return drawn(container, figure);
    });
    const [data, setData] = createSignal(scatter(1));

    render(() => <Plot data={data()} />);

    setData(scatter(2));
    flush();
    setData(scatter(3));
    flush();
    await settled();
    // Plotly is not asked to update a plot it is still creating.
    expect(Plotly.react).not.toHaveBeenCalled();

    first.resolve(undefined);
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));

    expect(figureOf(Plotly.react).data).toEqual(scatter(3));
  });

  test("a layout that says what the last one said is not handed to Plotly again", async () => {
    const { Plot, Plotly } = setup();
    const [tick, setTick] = createSignal(0);
    const [data, setData] = createSignal(scatter(1));
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    render(() => (
      <Plot
        data={data()}
        // A new object whenever `tick` changes, which says the same every time.
        layout={{ title: { text: "Sales" }, meta: { ticks: tick() * 0 }, shapes: [{ x0: 1 }] }}
        onInitialized={onInitialized}
        onUpdate={onUpdate}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());
    const held = figureOf(Plotly.newPlot).layout;

    setTick(1);
    flush();
    await settled();

    expect(Plotly.react).not.toHaveBeenCalled();
    expect(Plotly.relayout).not.toHaveBeenCalled();
    expect(onUpdate).not.toHaveBeenCalled();

    // A change elsewhere leaves the layout the plot holds in place, with whatever the user has
    // done to the plot since.
    setData(scatter(2));
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));
    expect(figureOf(Plotly.react).layout).toBe(held);
  });

  test("the figure onUpdate hands out, given back as props, is not drawn again", async () => {
    const { Plot, Plotly } = setup();
    const [layout, setLayout] = createSignal<PlotlyLayout>({ title: { text: "Sales" } });
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    render(() => (
      <Plot data={scatter(1)} layout={layout()} onInitialized={onInitialized} onUpdate={onUpdate} />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    // The layout the plot holds: after a zoom it says more than the prop did.
    const held = figureOf(Plotly.newPlot).layout;
    held.xaxis = { range: [2, 3], autorange: false };
    setLayout(held);
    flush();
    await settled();

    expect(Plotly.react).not.toHaveBeenCalled();
    expect(Plotly.relayout).not.toHaveBeenCalled();
    expect(onUpdate).not.toHaveBeenCalled();
  });

  test("onUpdate reports the changes Plotly makes to the figure itself", async () => {
    const { Plot, Plotly, emit } = setup();
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();
    const onResize = vi.fn();

    const { container } = render(() => (
      <Plot
        data={scatter(1)}
        onInitialized={onInitialized}
        onUpdate={onUpdate}
        onResize={onResize}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    // A zoom or a pan, a legend click, an updatemenu button, an animation, a redraw.
    emit("plotly_relayout", { "xaxis.range[0]": 1 });
    for (const event of ["restyle", "update", "animated", "redraw"]) emit(`plotly_${event}`);
    expect(onUpdate).toHaveBeenCalledTimes(5);
    const [figure, element] = onUpdate.mock.calls[0]!;
    expect(figure.data).toEqual(scatter(1));
    expect(element).toBe(container.firstElementChild);

    // Events that leave the figure as it is are not updates.
    emit("plotly_hover");
    emit("plotly_relayouting");
    expect(onUpdate).toHaveBeenCalledTimes(5);
    expect(onResize).not.toHaveBeenCalled();
    expect(Plotly.react).not.toHaveBeenCalled();
  });

  test("turning useResize off and on takes autosize and responsive away and brings them back", async () => {
    const { Plot, Plotly } = setup();
    const [useResize, setUseResize] = createSignal(true);
    const onInitialized = vi.fn();

    render(() => <Plot data={scatter(1)} useResize={useResize()} onInitialized={onInitialized} />);
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    setUseResize(false);
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));
    expect(figureOf(Plotly.react).layout).toStrictEqual({});
    expect(figureOf(Plotly.react).config).toStrictEqual({});

    setUseResize(true);
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(2));
    expect(figureOf(Plotly.react, 1).layout).toStrictEqual({ autosize: true });
    expect(figureOf(Plotly.react, 1).config).toStrictEqual({ responsive: true });
  });
});

describe("axis ranges", () => {
  const ranged = () => {
    const harness = setup();
    const [range, setRange] = createSignal<[number, number] | undefined>([0, 10]);
    const [title, setTitle] = createSignal("Sales");
    const [data, setData] = createSignal(scatter(1));
    const handlers = {
      onInitialized: vi.fn(),
      onUpdate: vi.fn(),
      onRelayout: vi.fn(),
      onError: vi.fn(),
    };
    const Ranged = () => (
      <harness.Plot
        data={data()}
        layout={{ title: { text: title() }, xaxis: { range: range(), showgrid: false } }}
        {...handlers}
      />
    );
    return { ...harness, ...handlers, Ranged, range, setRange, setTitle, setData };
  };

  test("a range that changes alone is a relayout of that range, not a redraw", async () => {
    const { Ranged, Plotly, setRange, onInitialized, onUpdate, onRelayout } = ranged();
    const next: [number, number] = [2, 8];

    const { container } = render(() => <Ranged />);
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    setRange(next);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));

    expect(Plotly.relayout).toHaveBeenCalledTimes(1);
    expect(Plotly.relayout.mock.calls[0]).toStrictEqual([
      container.firstElementChild,
      { "xaxis.range": [2, 8] },
    ]);
    // Plotly keeps the array it is given: it gets one of its own.
    expect(Plotly.relayout.mock.calls[0]![1]["xaxis.range"]).not.toBe(next);
    expect(Plotly.react).not.toHaveBeenCalled();
    // The component's own relayout is no news from the plot.
    expect(onRelayout).not.toHaveBeenCalled();
  });

  test("a relayout by the user reaches onRelayout, also after one of the component's own", async () => {
    const { Ranged, emit, setRange, onInitialized, onUpdate, onRelayout } = ranged();

    render(() => <Ranged />);
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());
    setRange([2, 8]);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));

    emit("plotly_relayout", { "xaxis.range[0]": 3 });

    expect(onRelayout).toHaveBeenCalledWith({ "xaxis.range[0]": 3 });
    expect(onUpdate).toHaveBeenCalledTimes(2);
  });

  test("a range that is taken away hands the axis back to autorange", async () => {
    const { Ranged, Plotly, setRange, onInitialized } = ranged();

    render(() => <Ranged />);
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    setRange(undefined);
    await waitFor(() => expect(Plotly.relayout).toHaveBeenCalledTimes(1));

    expect(Plotly.relayout.mock.calls[0]![1]).toStrictEqual({ "xaxis.autorange": true });
  });

  test("a range that changes along with anything else is a redraw", async () => {
    const { Ranged, Plotly, setRange, setTitle, setData, onInitialized } = ranged();

    render(() => <Ranged />);
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    setRange([1, 9]);
    setTitle("Revenue");
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));
    expect(figureOf(Plotly.react).layout).toStrictEqual({
      title: { text: "Revenue" },
      xaxis: { range: [1, 9], showgrid: false },
      autosize: true,
    });

    setRange([2, 8]);
    setData(scatter(2));
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(2));
    expect(figureOf(Plotly.react, 1).layout.xaxis?.range).toEqual([2, 8]);

    expect(Plotly.relayout).not.toHaveBeenCalled();
  });

  test("a relayout Plotly fails is reported, and the next change redraws", async () => {
    const { Ranged, Plotly, setRange, onInitialized, onError, onUpdate } = ranged();
    const error = new Error("Relayout failed");

    render(() => <Ranged />);
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    Plotly.relayout.mockRejectedValueOnce(error);
    setRange([2, 8]);
    await waitFor(() => expect(onError).toHaveBeenCalledWith(error));

    // What the plot shows is anyone's guess now: the whole figure goes to Plotly.
    setRange([3, 7]);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(Plotly.react).toHaveBeenCalledTimes(1);
    expect(figureOf(Plotly.react).layout.xaxis?.range).toEqual([3, 7]);
  });
});

describe("pacing", () => {
  test("draws once per frame at most, the latest figure", async () => {
    const frames = stubFrames();
    const { Plot, Plotly } = setup();
    const [data, setData] = createSignal(scatter(1));
    const onInitialized = vi.fn();

    render(() => <Plot data={data()} onInitialized={onInitialized} />);
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());
    frames.next();

    // The first change of a frame is drawn at once.
    setData(scatter(2));
    flush();
    expect(Plotly.react).toHaveBeenCalledTimes(1);
    await settled();

    // What follows in the same frame waits for the next one.
    setData(scatter(3));
    flush();
    setData(scatter(4));
    flush();
    await settled();
    expect(Plotly.react).toHaveBeenCalledTimes(1);

    frames.next();
    expect(Plotly.react).toHaveBeenCalledTimes(2);
    expect(figureOf(Plotly.react, 1).data).toEqual(scatter(4));

    // Nothing waits any more: no further draw comes with the frames.
    await settled();
    frames.next();
    frames.next();
    expect(Plotly.react).toHaveBeenCalledTimes(2);
    expect(frames.requested).toBe(0);
  });

  test("draws nothing into a container that is not displayed, until it is", async () => {
    const display = stubDisplay();
    const { Plot, Plotly } = setup();
    const [data, setData] = createSignal(scatter(1));
    const onInitialized = vi.fn();

    display.hide();
    render(() => <Plot data={data()} onInitialized={onInitialized} />);
    setData(scatter(2));
    flush();
    // An observer reports once when it starts, whatever it sees.
    display.notify();
    await settled();
    expect(Plotly.newPlot).not.toHaveBeenCalled();

    display.show();
    // Not from inside the observer: Plotly starts one of its own when it draws, which a browser
    // does not take well there.
    expect(Plotly.newPlot).not.toHaveBeenCalled();
    expect(display.watching).toBe(0);
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);
    // What the props say by then.
    expect(figureOf(Plotly.newPlot).data).toEqual(scatter(2));

    // The same for a plot that is hidden later: it is brought up to date when it is shown.
    display.hide();
    setData(scatter(3));
    flush();
    setData(scatter(4));
    flush();
    await settled();
    expect(Plotly.react).not.toHaveBeenCalled();

    display.show();
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));
    expect(figureOf(Plotly.react).data).toEqual(scatter(4));
  });

  test("a plot that unmounts while it waits to be displayed is never drawn", async () => {
    const display = stubDisplay();
    const { Plot, Plotly } = setup();

    display.hide();
    const { unmount } = render(() => <Plot data={scatter(1)} />);
    expect(display.watching).toBe(2);
    unmount();

    expect(display.watching).toBe(0);
    display.show();
    await settled();
    expect(Plotly.newPlot).not.toHaveBeenCalled();
    expect(Plotly.purge).not.toHaveBeenCalled();
  });
});

describe("events", () => {
  test("a Plotly event reaches its handler, and the handler's answer reaches Plotly", async () => {
    const { Plot, emit } = setup();
    const onClick = vi.fn();
    const onInitialized = vi.fn();

    render(() => (
      <Plot
        data={scatter(1)}
        onClick={onClick}
        onLegendClick={() => false}
        onHover={undefined}
        onInitialized={onInitialized}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    emit("plotly_click", { points: [1] });
    expect(onClick).toHaveBeenCalledWith({ points: [1] });
    // `false` is how a handler cancels Plotly's own handling of a legend click.
    expect(emit("plotly_legendclick")).toEqual([false]);
    // A handler prop set to undefined listens to nothing.
    expect(emit("plotly_hover")).toEqual([]);
  });

  test("the events Plotly.js 4 added have handlers too", async () => {
    const { Plot, emit } = setup();
    const onWebGlContextLost = vi.fn();
    const onLegendTitleDoubleClick = vi.fn(() => false);
    const onInitialized = vi.fn();

    render(() => (
      <Plot
        data={scatter(1)}
        onWebGlContextLost={onWebGlContextLost}
        onLegendTitleDoubleClick={onLegendTitleDoubleClick}
        onTreemapClick={() => false}
        onInitialized={onInitialized}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    emit("plotly_webglcontextlost", { layer: "gl" });
    expect(onWebGlContextLost).toHaveBeenCalledWith({ layer: "gl" });
    expect(emit("plotly_legendtitledoubleclick")).toEqual([false]);
    expect(emit("plotly_treemapclick")).toEqual([false]);
  });

  test("handlers that change after the plot is drawn are followed", async () => {
    const { Plot, emit, listenerCount } = setup();
    const first = vi.fn();
    const second = vi.fn();
    // Held in objects: a function handed to a signal is taken for a computation.
    const [click, setClick] = createSignal<{ handler?: () => void }>({ handler: first });
    const [hover, setHover] = createSignal<{ handler?: () => void }>({});
    const onInitialized = vi.fn();

    render(() => (
      <Plot
        data={scatter(1)}
        onClick={click().handler}
        onHover={hover().handler}
        onInitialized={onInitialized}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    // Replaced: the new handler is called, and Plotly still has one listener.
    setClick({ handler: second });
    flush();
    emit("plotly_click");
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(listenerCount("plotly_click")).toBe(1);

    // Added.
    const onHover = vi.fn();
    setHover({ handler: onHover });
    flush();
    emit("plotly_hover");
    expect(onHover).toHaveBeenCalledTimes(1);

    // Removed.
    setClick({});
    flush();
    expect(listenerCount("plotly_click")).toBe(0);
  });

  test("a handler taken away and given back while Plotly is drawing listens once", async () => {
    const { Plot, Plotly, drawn, emit, listenerCount } = setup();
    const update = Promise.withResolvers<undefined>();
    const handler = vi.fn();
    const [click, setClick] = createSignal<{ handler?: () => void }>({ handler });
    const [data, setData] = createSignal(scatter(1));
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    render(() => (
      <Plot
        data={data()}
        onClick={click().handler}
        onInitialized={onInitialized}
        onUpdate={onUpdate}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    Plotly.react.mockImplementationOnce(async (container, figure) => {
      await update.promise;
      return drawn(container, figure);
    });
    setData(scatter(2));
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));

    // Plotly sets its listeners aside while it redraws: nothing is attached or detached now.
    setClick({});
    flush();
    expect(listenerCount("plotly_click")).toBe(1);
    setClick({ handler });
    flush();

    update.resolve(undefined);
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());

    expect(listenerCount("plotly_click")).toBe(1);
    emit("plotly_click");
    expect(handler).toHaveBeenCalledTimes(1);
  });

  test("a handler taken away while Plotly is drawing is detached once it has drawn", async () => {
    const { Plot, Plotly, drawn, listenerCount } = setup();
    const update = Promise.withResolvers<undefined>();
    const [click, setClick] = createSignal<{ handler?: () => void }>({ handler: () => {} });
    const [data, setData] = createSignal(scatter(1));
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    render(() => (
      <Plot
        data={data()}
        onClick={click().handler}
        onInitialized={onInitialized}
        onUpdate={onUpdate}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    Plotly.react.mockImplementationOnce(async (container, figure) => {
      await update.promise;
      return drawn(container, figure);
    });
    setData(scatter(2));
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));
    setClick({});
    flush();

    update.resolve(undefined);
    await waitFor(() => expect(onUpdate).toHaveBeenCalled());

    expect(listenerCount("plotly_click")).toBe(0);
  });
});

describe("resizing", () => {
  test("onResize reports the plot Plotly has resized to its container", async () => {
    const { Plot, emit } = setup();
    const onResize = vi.fn();
    const onUpdate = vi.fn();
    const onInitialized = vi.fn();

    render(() => (
      <Plot
        data={scatter(1)}
        onResize={onResize}
        onUpdate={onUpdate}
        onInitialized={onInitialized}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    // Plotly's resize is a relayout of its own, which asks for `autosize` and nothing else.
    emit("plotly_relayout", { autosize: true });

    expect(onResize).toHaveBeenCalledTimes(1);
    // The figure is what it was.
    expect(onUpdate).not.toHaveBeenCalled();
  });
});

describe("errors with onError", () => {
  test("a failed first draw is reported, and the next change draws again", async () => {
    const { Plot, Plotly } = setup();
    const error = new Error("Plot creation failed");
    Plotly.newPlot.mockRejectedValueOnce(error);
    const [data, setData] = createSignal(scatter(1));
    const onError = vi.fn();
    const onInitialized = vi.fn();

    render(() => <Plot data={data()} onError={onError} onInitialized={onInitialized} />);
    await waitFor(() => expect(onError).toHaveBeenCalledWith(error));
    expect(onInitialized).not.toHaveBeenCalled();

    setData(scatter(2));
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));

    // There was no plot to update: it is created.
    expect(Plotly.newPlot).toHaveBeenCalledTimes(2);
    expect(Plotly.react).not.toHaveBeenCalled();
  });

  test("an error Plotly throws instead of rejecting with is reported too", async () => {
    const { Plot, Plotly } = setup();
    const error = new Error("No DOM element");
    Plotly.newPlot.mockImplementationOnce(() => {
      throw error;
    });
    const onError = vi.fn();

    render(() => <Plot data={scatter(1)} onError={onError} />);

    await waitFor(() => expect(onError).toHaveBeenCalledWith(error));
  });

  test("a failed update is reported, and the plot stays", async () => {
    const { Plot, Plotly } = setup();
    const error = new Error("Plot update failed");
    const [data, setData] = createSignal(scatter(1));
    const onError = vi.fn();
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    render(() => (
      <Plot data={data()} onError={onError} onInitialized={onInitialized} onUpdate={onUpdate} />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    Plotly.react.mockRejectedValueOnce(error);
    setData(scatter(2));
    await waitFor(() => expect(onError).toHaveBeenCalledWith(error));
    expect(onUpdate).not.toHaveBeenCalled();

    setData(scatter(3));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);
    expect(Plotly.purge).not.toHaveBeenCalled();
  });
});

describe("unmounting", () => {
  test("reports the figure, then purges the plot", async () => {
    const { Plot, Plotly, listenerCount } = setup();
    const onInitialized = vi.fn();
    const purged: (PlotlyData[] | "purge")[] = [];
    Plotly.purge.mockImplementationOnce(() => purged.push("purge"));

    const { container, unmount } = render(() => (
      <Plot
        data={scatter(1, 2)}
        onClick={() => {}}
        onInitialized={onInitialized}
        onPurge={(figure) => purged.push(figure.data)}
      />
    ));
    const plot = container.firstElementChild;
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());
    expect(listenerCount("plotly_click")).toBe(1);

    unmount();

    // onPurge sees the figure Plotly is about to throw away.
    expect(purged).toEqual([scatter(1, 2), "purge"]);
    expect(Plotly.purge).toHaveBeenCalledWith(plot);
  });

  test("before the first draw has finished: the container is purged, and nothing is reported", async () => {
    const { Plot, Plotly } = setup();
    const first = Promise.withResolvers<HTMLElement>();
    Plotly.newPlot.mockImplementationOnce(() => first.promise as ReturnType<typeof Plotly.newPlot>);
    const onInitialized = vi.fn();
    const onPurge = vi.fn();
    const onError = vi.fn();

    const { container, unmount } = render(() => (
      <Plot data={scatter(1)} onInitialized={onInitialized} onPurge={onPurge} onError={onError} />
    ));
    const plot = container.firstElementChild as HTMLElement;
    unmount();

    expect(Plotly.purge).toHaveBeenCalledWith(plot);
    expect(onPurge).not.toHaveBeenCalled();

    // Whatever Plotly answers afterwards goes nowhere.
    first.reject(new Error("purged while drawing"));
    await settled();

    expect(onInitialized).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  test("an update that finishes after the unmount is not reported", async () => {
    const { Plot, Plotly } = setup();
    const update = Promise.withResolvers<HTMLElement>();
    const [data, setData] = createSignal(scatter(1));
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    const { container, unmount } = render(() => (
      <Plot data={data()} onInitialized={onInitialized} onUpdate={onUpdate} />
    ));
    const plot = container.firstElementChild as HTMLElement;
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    Plotly.react.mockImplementationOnce(() => update.promise as ReturnType<typeof Plotly.react>);
    setData(scatter(2));
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));
    unmount();

    update.resolve(plot);
    await settled();

    expect(onUpdate).not.toHaveBeenCalled();
  });

  test("a figure that waits for the next frame is not drawn after the unmount", async () => {
    const frames = stubFrames();
    const { Plot, Plotly } = setup();
    const [data, setData] = createSignal(scatter(1));
    const onInitialized = vi.fn();

    const { unmount } = render(() => <Plot data={data()} onInitialized={onInitialized} />);
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    setData(scatter(2));
    flush();
    unmount();

    expect(frames.requested).toBe(0);
    expect(Plotly.react).not.toHaveBeenCalled();
  });

  test("an onPurge that throws does not keep Plotly from purging the plot", async () => {
    const { Plot, Plotly } = setup();
    const onInitialized = vi.fn();
    // Solid reports an error thrown during cleanup on the console.
    const reported = vi.spyOn(console, "error").mockImplementation(() => {});

    const { unmount } = render(() => (
      <Plot
        data={scatter(1)}
        onInitialized={onInitialized}
        onPurge={() => {
          throw new Error("onPurge failed");
        }}
      />
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    tryCatch(unmount);

    expect(Plotly.purge).toHaveBeenCalledTimes(1);
    reported.mockRestore();
  });

  test("a first draw that finishes after the unmount is not reported either", async () => {
    const { Plot, Plotly } = setup();
    const first = Promise.withResolvers<HTMLElement>();
    Plotly.newPlot.mockImplementationOnce(() => first.promise as ReturnType<typeof Plotly.newPlot>);
    const onInitialized = vi.fn();

    const { container, unmount } = render(() => (
      <Plot data={scatter(1)} onClick={() => {}} onInitialized={onInitialized} />
    ));
    const plot = container.firstElementChild as HTMLElement;
    unmount();

    first.resolve(plot);
    await settled();

    expect(onInitialized).not.toHaveBeenCalled();
  });
});

describe("loading Plotly on demand", () => {
  const lazy = () => {
    const { Plotly, connected } = setup();
    const requests: PromiseWithResolvers<{ default: PlotlyModule }>[] = [];
    const loader = vi.fn(() => {
      const request = Promise.withResolvers<{ default: PlotlyModule }>();
      requests.push(request);
      return request.promise;
    });
    return { Plot: createPlotComponent(loader), Plotly, connected, loader, requests };
  };

  test("asks for Plotly when the first plot draws, once for every plot", async () => {
    const { Plot, Plotly, loader, requests } = lazy();
    expect(loader).not.toHaveBeenCalled();

    render(() => (
      <>
        <Plot id="a" data={scatter(1)} />
        <Plot id="b" data={scatter(2)} />
      </>
    ));

    expect(loader).toHaveBeenCalledTimes(1);
    expect(Plotly.newPlot).not.toHaveBeenCalled();

    requests[0]!.resolve({ default: Plotly });
    await waitFor(() => expect(Plotly.newPlot).toHaveBeenCalledTimes(2));

    expect(Plotly.newPlot.mock.calls.map(([container]) => container.id)).toEqual(["a", "b"]);
    expect(Plotly.newPlot.mock.calls.map(([, figure]) => (figure as Figure).data)).toEqual([
      scatter(1),
      scatter(2),
    ]);

    // A plot rendered later draws at once, with the Plotly already loaded.
    render(() => <Plot id="c" data={scatter(3)} />);
    expect(Plotly.newPlot).toHaveBeenCalledTimes(3);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test("accepts a module that is Plotly itself, not a namespace around it", async () => {
    const { Plotly } = setup();
    const Plot = createPlotComponent(async () => Plotly);

    render(() => <Plot data={scatter(1)} />);

    await waitFor(() => expect(Plotly.newPlot).toHaveBeenCalledTimes(1));
  });

  test("a failed load is reported, and the next draw asks again", async () => {
    const { Plot, Plotly, loader, requests } = lazy();
    const error = new Error("Failed to fetch dynamically imported module");
    const [data, setData] = createSignal(scatter(1));
    const onError = vi.fn();

    render(() => <Plot data={data()} onError={onError} />);
    requests[0]!.reject(error);
    await waitFor(() => expect(onError).toHaveBeenCalledWith(error));

    setData(scatter(2));
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));

    requests[1]!.resolve({ default: Plotly });
    await waitFor(() => expect(Plotly.newPlot).toHaveBeenCalledTimes(1));
    expect(figureOf(Plotly.newPlot).data).toEqual(scatter(2));
  });

  test("a plot that is not displayed does not ask for Plotly", async () => {
    const display = stubDisplay();
    const { Plot, loader } = lazy();

    display.hide();
    render(() => <Plot data={scatter(1)} />);
    await settled();
    expect(loader).not.toHaveBeenCalled();

    display.show();
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(1));
  });

  test("unmounting while Plotly loads draws nothing", async () => {
    const { Plot, Plotly, requests } = lazy();

    const { unmount } = render(() => <Plot data={scatter(1)} />);
    unmount();
    requests[0]!.resolve({ default: Plotly });
    await settled();

    expect(Plotly.newPlot).not.toHaveBeenCalled();
    expect(Plotly.purge).not.toHaveBeenCalled();
  });
});
