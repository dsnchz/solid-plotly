import type { PlotlyHTMLElement } from "plotly.js-dist-min";
import { type Component, createMemo, createSignal, Errored, Loading } from "solid-js";

import { createPlotComponent, type PlotlyData, type PlotlyFigure } from "../../index";

const DATA: PlotlyData[] = [{ type: "scatter", mode: "lines", name: "Sales", y: [1, 2, 3] }];

const SIZE = { width: 400, height: 300 };

export type Scenario = {
  readonly name: string;
  readonly App: Component;
  /** Every plot the scenario drew on the client, in drawing order. */
  readonly plots: PlotlyHTMLElement[];
  /** How many traces each of those plots had when it was first drawn. */
  readonly firstTraces: number[];
  /** How many plots the scenario renders. */
  readonly plotCount: number;
  /** Text the server rendered around the plot, which hydration must claim, not re-create. */
  readonly serverText: readonly string[];
  /** Changes the first plot's title after hydration: the hydrated plot must follow. */
  readonly retitle: (title: string) => void;
  /** Whether the plot's data are still loading after hydration (`afterHydrate` lands them). */
  readonly pendingData?: boolean;
  /**
   * Whether the server streams the page (`renderToStream`): it waits for the scenario's async
   * data and sends them with the markup, for the client to adopt.
   */
  readonly streamed?: boolean;
  /** Runs on the client once the plot's frame is up: lands the pending data. */
  readonly afterHydrate?: () => void;
};

/** What a scenario records about the plots it draws. */
const record = () => {
  const plots: PlotlyHTMLElement[] = [];
  const firstTraces: number[] = [];
  return {
    plots,
    firstTraces,
    onInitialized: (figure: PlotlyFigure, element: PlotlyHTMLElement) => {
      plots.push(element);
      firstTraces.push(figure.data.length);
    },
  };
};

/**
 * Each call returns a fresh scenario, so the server and client halves never share state.
 * Plotly.js does not load outside a browser, so every scenario loads it on demand: the server
 * half renders without it, and the client half draws with the real one.
 */
export const scenarios: readonly (() => Scenario)[] = [
  () => {
    const Plot = createPlotComponent(() => import("plotly.js-dist-min"));
    const { plots, firstTraces, onInitialized } = record();
    const [title, setTitle] = createSignal("Revenue");
    return {
      name: "props, class and style",
      plots,
      firstTraces,
      plotCount: 1,
      serverText: ["Quarterly report"],
      retitle: setTitle,
      App: () => (
        <main>
          <h2>Quarterly report</h2>
          <Plot
            id="sales"
            class="plot"
            style={{ height: "300px" }}
            data={DATA}
            layout={{ ...SIZE, title: { text: title() } }}
            useResize={false}
            // A function in the props: nothing may try to serialize them.
            onClick={() => {}}
            onInitialized={onInitialized}
          />
        </main>
      ),
    };
  },
  () => {
    const Plot = createPlotComponent(() => import("plotly.js-dist-min"));
    const { plots, firstTraces, onInitialized } = record();
    const [title, setTitle] = createSignal("First");
    return {
      name: "two plots between other content",
      plots,
      firstTraces,
      plotCount: 2,
      serverText: ["Before", "Between", "After"],
      retitle: setTitle,
      App: () => (
        <section>
          <p>Before</p>
          <Plot
            id="first"
            class="plot"
            data={DATA}
            layout={{ ...SIZE, title: { text: title() } }}
            useResize={false}
            onInitialized={onInitialized}
          />
          <p>Between</p>
          <Plot
            id="second"
            class="plot"
            data={DATA}
            layout={{ ...SIZE, title: { text: "Second" } }}
            useResize={false}
            onInitialized={onInitialized}
          />
          <p>After</p>
        </section>
      ),
    };
  },
  () => {
    const Plot = createPlotComponent(() => import("plotly.js-dist-min"));
    const { plots, firstTraces, onInitialized } = record();
    const [title, setTitle] = createSignal("Boundaries");
    return {
      name: "inside Errored and Loading boundaries",
      plots,
      firstTraces,
      plotCount: 1,
      serverText: ["Dashboard"],
      retitle: setTitle,
      App: () => (
        <Errored fallback={(error) => <p>{String(error())}</p>}>
          <Loading fallback={<p>loading</p>}>
            <h2>Dashboard</h2>
            <Plot
              class="plot"
              data={DATA}
              layout={{ ...SIZE, title: { text: title() } }}
              useResize={false}
              onInitialized={onInitialized}
            />
          </Loading>
        </Errored>
      ),
    };
  },
  () => {
    const Plot = createPlotComponent(() => import("plotly.js-dist-min"));
    const { plots, firstTraces, onInitialized } = record();
    const [title, setTitle] = createSignal("Latency");
    // Never lands on the server; the client lands it after hydration (afterHydrate).
    const request = Promise.withResolvers<PlotlyData[]>();
    return {
      name: "async data that land after hydration",
      plots,
      firstTraces,
      plotCount: 1,
      serverText: ["Live data"],
      retitle: setTitle,
      pendingData: true,
      afterHydrate: () => request.resolve(DATA),
      App: () => {
        const data = createMemo(() => request.promise);
        return (
          <article>
            <h2>Live data</h2>
            <Plot
              class="plot"
              data={data()}
              layout={{ ...SIZE, title: { text: title() } }}
              useResize={false}
              onInitialized={onInitialized}
            />
          </article>
        );
      },
    };
  },
  () => {
    const Plot = createPlotComponent(() => import("plotly.js-dist-min"));
    const { plots, firstTraces, onInitialized } = record();
    const [title, setTitle] = createSignal("Orders");
    return {
      name: "async data the server resolved and streamed",
      plots,
      firstTraces,
      plotCount: 1,
      serverText: ["Streamed data"],
      retitle: setTitle,
      streamed: true,
      App: () => {
        // Answered on the server only. In the browser the request never answers, so the plot
        // can only have traces if the client adopted the ones the server sent.
        const data = createMemo(() =>
          typeof window === "undefined"
            ? Promise.resolve(DATA)
            : Promise.withResolvers<PlotlyData[]>().promise,
        );
        return (
          <article>
            <h2>Streamed data</h2>
            <Plot
              class="plot"
              data={data()}
              layout={{ ...SIZE, title: { text: title() } }}
              useResize={false}
              onInitialized={onInitialized}
            />
          </article>
        );
      },
    };
  },
];
