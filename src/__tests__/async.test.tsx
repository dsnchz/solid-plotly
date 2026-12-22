import { render, waitFor } from "@solidjs/testing-library";
import { createSignal, Errored, flush, Loading, Show } from "solid-js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { createPlotComponent, type PlotlyModule } from "../createPlotComponent";
import type { PlotlyData, PlotlyLayout } from "../types";
import {
  createFallback,
  createSource,
  figureOf,
  scatter,
  settled,
  setup,
  stubResizeObserver,
} from "./harness";

beforeEach(() => {
  stubResizeObserver();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("async props", () => {
  test("pending data: the plot's frame at once, the traces when they land", async () => {
    const { Plot, Plotly } = setup();
    const data = createSource<PlotlyData[]>();
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    render(() => (
      <Plot
        data={data.value()}
        layout={{ title: { text: "Sales" } }}
        onInitialized={onInitialized}
        onUpdate={onUpdate}
      />
    ));

    // In the same pass as the render: everything but the traces.
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);
    expect(figureOf(Plotly.newPlot)).toStrictEqual({
      data: [],
      layout: { title: { text: "Sales" }, autosize: true },
      config: { responsive: true },
      frames: undefined,
    });
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));

    data.current.resolve(scatter(1, 2));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));

    // The same plot, updated.
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);
    expect(figureOf(Plotly.react).data).toEqual(scatter(1, 2));
  });

  test("a refetch keeps the plot and its traces until the new ones land", async () => {
    const { Plot, Plotly } = setup();
    const data = createSource<PlotlyData[]>();

    render(() => <Plot data={data.value()} />);
    data.current.resolve(scatter(1));
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));

    data.refetch();
    expect(data.count).toBe(2);
    // Nothing reaches the plot while the refetch is pending: no empty frame in between.
    expect(Plotly.react).toHaveBeenCalledTimes(1);

    data.current.resolve(scatter(2));
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(2));

    expect(figureOf(Plotly.react, 1).data).toEqual(scatter(2));
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);
  });

  test("data that is ready: the plot at once, with its traces", () => {
    const { Plot, Plotly } = setup();

    render(() => <Plot data={scatter(1)} />);

    expect(figureOf(Plotly.newPlot).data).toEqual(scatter(1));
  });

  test("a pending prop other than data delays the plot", async () => {
    const { Plot, Plotly } = setup();
    const layout = createSource<PlotlyLayout>();

    const { container } = render(() => <Plot data={scatter(1)} layout={layout.value()} />);

    // The container is there; the plot is not.
    expect(container.querySelector("#solid-plotly")).toBeInTheDocument();
    expect(Plotly.newPlot).not.toHaveBeenCalled();

    layout.current.resolve({ title: { text: "Sales" } });
    await waitFor(() => expect(Plotly.newPlot).toHaveBeenCalledTimes(1));

    expect(figureOf(Plotly.newPlot)).toMatchObject({
      data: scatter(1),
      layout: { title: { text: "Sales" }, autosize: true },
    });
  });

  test("unmounting before the plot is drawn purges nothing", () => {
    const { Plot, Plotly } = setup();
    const layout = createSource<PlotlyLayout>();

    const { unmount } = render(() => <Plot data={scatter(1)} layout={layout.value()} />);
    unmount();

    expect(Plotly.newPlot).not.toHaveBeenCalled();
    expect(Plotly.purge).not.toHaveBeenCalled();
  });
});

describe("Loading boundaries", () => {
  test("pending plot props do not show the fallback of a Loading around the plot", () => {
    const { Plot, Plotly } = setup();
    const data = createSource<PlotlyData[]>();
    const layout = createSource<PlotlyLayout>();

    const { container, queryByText } = render(() => (
      <Loading fallback={<p>loading</p>}>
        <Plot id="with-data" data={data.value()} />
        <Plot id="with-layout" data={scatter(1)} layout={layout.value()} />
      </Loading>
    ));

    expect(queryByText("loading")).not.toBeInTheDocument();
    expect(container.querySelectorAll("div[id]")).toHaveLength(2);
    // Pending data: the frame. Pending layout: nothing yet.
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);
    expect(Plotly.newPlot.mock.calls[0]![0].id).toBe("with-data");
  });

  test("a value read outside the plot shows the fallback until it loads", async () => {
    const { Plot, Plotly } = setup();
    const data = createSource<PlotlyData[]>();

    const { container, queryByText } = render(() => (
      <Loading fallback={<p>loading</p>}>
        <Show when={data.value()}>{(loaded) => <Plot data={loaded()} />}</Show>
      </Loading>
    ));

    expect(queryByText("loading")).toBeInTheDocument();
    expect(container.querySelector("#solid-plotly")).not.toBeInTheDocument();
    expect(Plotly.newPlot).not.toHaveBeenCalled();

    data.current.resolve(scatter(1));
    await waitFor(() => expect(Plotly.newPlot).toHaveBeenCalledTimes(1));

    expect(queryByText("loading")).not.toBeInTheDocument();
    // The plot, with its traces: no empty frame first.
    expect(figureOf(Plotly.newPlot).data).toEqual(scatter(1));
  });

  test("a plot under a boundary another component suspends is drawn when it resolves", async () => {
    const { Plot, Plotly, connected } = setup();
    const label = createSource<string>();

    const { queryByText } = render(() => (
      <Loading fallback={<p>loading</p>}>
        <Plot data={scatter(1)} />
        <span>{label.value()}</span>
      </Loading>
    ));

    expect(queryByText("loading")).toBeInTheDocument();
    expect(Plotly.newPlot).not.toHaveBeenCalled();

    label.current.resolve("ready");
    await waitFor(() => expect(Plotly.newPlot).toHaveBeenCalledTimes(1));

    // Plotly measures its container, so it must be in the document by then.
    expect(connected).toEqual([true]);
    expect(queryByText("ready")).toBeInTheDocument();
  });
});

describe("Errored boundaries", () => {
  test("rejected data replace the plot with the fallback; reset brings the plot back", async () => {
    const { Plot, Plotly } = setup();
    const data = createSource<PlotlyData[]>();
    const errored = createFallback();

    const { container, queryByText, findByText } = render(() => (
      <Errored fallback={errored.fallback}>
        <Plot data={data.value()} />
      </Errored>
    ));
    const plot = container.querySelector("#solid-plotly");
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);

    data.current.reject(new Error("failed to load"));
    expect(await findByText("failed to load")).toBeInTheDocument();

    // Out of the document, but not purged.
    expect(plot).not.toBeInTheDocument();
    expect(Plotly.purge).not.toHaveBeenCalled();

    // reset() asks the failed source again; the fallback stays until it answers.
    errored.reset();
    await waitFor(() => expect(data.count).toBe(2));
    expect(queryByText("failed to load")).toBeInTheDocument();

    data.current.resolve(scatter(3));
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));

    // The same container is back, and the same plot in it, updated.
    expect(queryByText("failed to load")).not.toBeInTheDocument();
    expect(container.querySelector("#solid-plotly")).toBe(plot);
    expect(figureOf(Plotly.react).data).toEqual(scatter(3));
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);
  });

  test("a rejected refetch replaces the plot with the fallback; reset brings the same plot back", async () => {
    const { Plot, Plotly } = setup();
    const data = createSource<PlotlyData[]>();
    const errored = createFallback();

    const { queryByText, findByText, unmount } = render(() => (
      <Errored fallback={errored.fallback}>
        <Plot data={data.value()} />
      </Errored>
    ));
    data.current.resolve(scatter(1));
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(1));

    data.refetch();
    data.current.reject(new Error("refetch failed"));
    expect(await findByText("refetch failed")).toBeInTheDocument();
    expect(Plotly.purge).not.toHaveBeenCalled();

    errored.reset();
    await waitFor(() => expect(data.count).toBe(3));
    data.current.resolve(scatter(2));
    await waitFor(() => expect(Plotly.react).toHaveBeenCalledTimes(2));

    expect(queryByText("refetch failed")).not.toBeInTheDocument();
    expect(figureOf(Plotly.react, 1).data).toEqual(scatter(2));
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);

    // The plot goes with the component.
    unmount();
    expect(Plotly.purge).toHaveBeenCalledTimes(1);
  });

  test("a first draw Plotly fails, without onError: the fallback, and reset draws again", async () => {
    const { Plot, Plotly, connected } = setup();
    Plotly.newPlot.mockRejectedValueOnce(new Error("Missing Mapbox access token"));
    const errored = createFallback();
    const onInitialized = vi.fn();

    const { queryByText, findByText } = render(() => (
      <Errored fallback={errored.fallback}>
        <Plot data={scatter(1)} onInitialized={onInitialized} />
      </Errored>
    ));

    expect(await findByText("Missing Mapbox access token")).toBeInTheDocument();
    expect(onInitialized).not.toHaveBeenCalled();

    errored.reset();
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));

    expect(queryByText("Missing Mapbox access token")).not.toBeInTheDocument();
    // Created again, in a container that is back in the document for Plotly to measure. (The
    // rejected first call never reached the fake that records this.)
    expect(Plotly.newPlot).toHaveBeenCalledTimes(2);
    expect(connected).toEqual([true]);
    expect(figureOf(Plotly.newPlot, 1).data).toEqual(scatter(1));
  });

  test("an update Plotly fails, without onError: the fallback, and reset updates again", async () => {
    const { Plot, Plotly } = setup();
    const [data, setData] = createSignal(scatter(1));
    const errored = createFallback();
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    const { queryByText, findByText } = render(() => (
      <Errored fallback={errored.fallback}>
        <Plot data={data()} onInitialized={onInitialized} onUpdate={onUpdate} />
      </Errored>
    ));
    await waitFor(() => expect(onInitialized).toHaveBeenCalled());

    Plotly.react.mockRejectedValueOnce(new Error("update failed"));
    setData(scatter(2));
    expect(await findByText("update failed")).toBeInTheDocument();
    expect(Plotly.purge).not.toHaveBeenCalled();

    errored.reset();
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));

    expect(queryByText("update failed")).not.toBeInTheDocument();
    expect(figureOf(Plotly.react, 1).data).toEqual(scatter(2));
    expect(Plotly.newPlot).toHaveBeenCalledTimes(1);
  });

  test("a second failure after a retry reaches the boundary again", async () => {
    const { Plot, Plotly } = setup();
    Plotly.newPlot
      .mockRejectedValueOnce(new Error("first failure"))
      .mockRejectedValueOnce(new Error("second failure"));
    const errored = createFallback();

    const { findByText } = render(() => (
      <Errored fallback={errored.fallback}>
        <Plot data={scatter(1)} />
      </Errored>
    ));
    expect(await findByText("first failure")).toBeInTheDocument();

    errored.reset();

    expect(await findByText("second failure")).toBeInTheDocument();
  });

  test("a Plotly error reaches the boundary while another prop is pending", async () => {
    const { Plot, Plotly } = setup();
    const drawing = Promise.withResolvers<never>();
    Plotly.newPlot.mockImplementationOnce(() => drawing.promise);
    const layout = createSource<PlotlyLayout>();
    const errored = createFallback();

    const { findByText } = render(() => (
      <Errored fallback={errored.fallback}>
        <Plot data={scatter(1)} layout={layout.value()} />
      </Errored>
    ));
    layout.current.resolve({});
    await waitFor(() => expect(Plotly.newPlot).toHaveBeenCalledTimes(1));

    // The layout is being fetched again when the draw fails: the error does not wait for it.
    layout.refetch();
    drawing.reject(new Error("draw failed"));

    expect(await findByText("draw failed")).toBeInTheDocument();
  });

  test("nothing more is drawn behind the fallback of a failed draw", async () => {
    const { Plotly } = setup();
    const requests: PromiseWithResolvers<PlotlyModule>[] = [];
    const loader = vi.fn(() => {
      const request = Promise.withResolvers<PlotlyModule>();
      requests.push(request);
      return request.promise;
    });
    const Plot = createPlotComponent(loader);
    const [data, setData] = createSignal(scatter(1));
    const errored = createFallback();

    const { findByText } = render(() => (
      <Errored fallback={errored.fallback}>
        <Plot data={data()} />
      </Errored>
    ));
    // A second figure waits for its turn when the first one fails.
    setData(scatter(2));
    flush();
    requests[0]!.reject(new Error("chunk failed"));
    expect(await findByText("chunk failed")).toBeInTheDocument();
    await settled();

    // It is not drawn into the container the fallback has replaced.
    expect(loader).toHaveBeenCalledTimes(1);

    errored.reset();
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
    requests[1]!.resolve(Plotly);
    await waitFor(() => expect(Plotly.newPlot).toHaveBeenCalledTimes(1));

    // The retry draws what the props describe by then.
    expect(figureOf(Plotly.newPlot).data).toEqual(scatter(2));
  });

  test("an onError that throws sends its error to the boundary, and the plot goes on", async () => {
    const { Plot, Plotly } = setup();
    Plotly.newPlot.mockRejectedValueOnce(new Error("draw failed"));
    const errored = createFallback();
    const [data, setData] = createSignal(scatter(1));
    const onInitialized = vi.fn();
    const onUpdate = vi.fn();

    const { findByText } = render(() => (
      <Errored fallback={errored.fallback}>
        <Plot
          data={data()}
          onInitialized={onInitialized}
          onUpdate={onUpdate}
          onError={() => {
            throw new Error("onError failed");
          }}
        />
      </Errored>
    ));
    expect(await findByText("onError failed")).toBeInTheDocument();

    errored.reset();
    await waitFor(() => expect(onInitialized).toHaveBeenCalledTimes(1));

    // Later changes are still drawn.
    setData(scatter(2));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
  });

  test("with onError, a Plotly error stays out of the boundary", async () => {
    const { Plot, Plotly } = setup();
    Plotly.newPlot.mockRejectedValueOnce(new Error("handled"));
    const errored = createFallback();
    const onError = vi.fn();

    const { container, queryByText } = render(() => (
      <Errored fallback={errored.fallback}>
        <Plot data={scatter(1)} onError={onError} />
      </Errored>
    ));
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    flush();

    expect(queryByText("handled")).not.toBeInTheDocument();
    expect(container.querySelector("#solid-plotly")).toBeInTheDocument();
  });

  test("a rejected prop other than data: the plot is drawn after reset", async () => {
    const { Plot, Plotly } = setup();
    const layout = createSource<PlotlyLayout>();
    const errored = createFallback();

    const { findByText } = render(() => (
      <Errored fallback={errored.fallback}>
        <Plot data={scatter(1)} layout={layout.value()} />
      </Errored>
    ));

    layout.current.reject(new Error("no layout"));
    expect(await findByText("no layout")).toBeInTheDocument();
    expect(Plotly.newPlot).not.toHaveBeenCalled();

    errored.reset();
    await waitFor(() => expect(layout.count).toBe(2));
    layout.current.resolve({ title: { text: "Sales" } });
    await waitFor(() => expect(Plotly.newPlot).toHaveBeenCalledTimes(1));

    expect(figureOf(Plotly.newPlot).layout).toStrictEqual({
      title: { text: "Sales" },
      autosize: true,
    });
  });

  test("unmounting while the fallback is shown purges the plot", async () => {
    const { Plot, Plotly } = setup();
    const data = createSource<PlotlyData[]>();
    const errored = createFallback();

    const { findByText, unmount } = render(() => (
      <Errored fallback={errored.fallback}>
        <Plot data={data.value()} />
      </Errored>
    ));
    data.current.reject(new Error("failed to load"));
    expect(await findByText("failed to load")).toBeInTheDocument();

    unmount();

    expect(Plotly.purge).toHaveBeenCalledTimes(1);
  });
});
