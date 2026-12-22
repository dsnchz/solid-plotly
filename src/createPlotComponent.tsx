import { tryCatch } from "@dschz/try-catch";
import { isServer, type JSX } from "@solidjs/web";
import type { PlotlyHTMLElement } from "plotly.js-dist-min";
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  untrack,
} from "solid-js";

import { PLOT_COMPONENT_EVENT_NAMES } from "./constants";
import type {
  PlotComponentEventHandlers,
  PlotComponentEventName,
  PlotlyConfig,
  PlotlyData,
  PlotlyEventName,
  PlotlyFrame,
  PlotlyLayout,
  UpdateFigureCallback,
} from "./types";
import { convertComponentEventNameToPlotlyEventName, getFigureData } from "./utils";

/**
 * Props interface for the Plot component created by createPlotComponent.
 *
 * Combines all Plotly event handlers with component-specific props for data visualization.
 * All props except `data` are optional, allowing for flexible usage patterns.
 *
 * @example
 * ```tsx
 * const Plot = createPlotComponent(Plotly);
 *
 * <Plot
 *   data={[{ x: [1, 2, 3], y: [1, 4, 2], type: 'scatter' }]}
 *   layout={{ title: { text: 'My Chart' } }}
 *   onClick={(event) => console.log('Clicked:', event.points)}
 *   useResize={true}
 * />
 * ```
 */
export type PlotProps = PlotComponentEventHandlers & {
  /** Unique identifier for the plot container element @default "solid-plotly" */
  readonly id?: string;
  /** CSS class name(s) to apply to the plot container @default undefined */
  readonly class?: string;
  /** Inline CSS styles for the plot container @default { position: "relative", display: "inline-block" } */
  readonly style?: JSX.CSSProperties;
  /** Plotly configuration options for plot behavior and appearance @default {} */
  readonly config?: PlotlyConfig;
  /**
   * Array of data traces to be plotted (required). While an async source loads its first value,
   * the plot is drawn without traces.
   */
  readonly data: PlotlyData[];
  /** Animation frames for animated plots @default undefined */
  readonly frames?: PlotlyFrame[];
  /** Layout configuration for axes, title, margins, etc. @default {} */
  readonly layout?: PlotlyLayout;
  /** Callback fired when the plot is first drawn @default undefined */
  readonly onInitialized?: UpdateFigureCallback;
  /** Callback fired before the plot is purged, when the component unmounts @default undefined */
  readonly onPurge?: UpdateFigureCallback;
  /** Callback fired when the plot has been redrawn with new data, layout, config or frames @default undefined */
  readonly onUpdate?: UpdateFigureCallback;
  /** Callback fired when the plot is resized (only when useResize is true) @default undefined */
  readonly onResize?: () => void;
  /**
   * Callback fired when Plotly fails to load, draw, update or resize the plot. Without it, the
   * error goes to the nearest `<Errored>` boundary.
   * @default undefined
   */
  readonly onError?: (e: Error) => void;
  /**
   * Ref to the plot container div element: a variable, a callback, or an array of them.
   * @default undefined
   */
  readonly ref?: JSX.Ref<HTMLDivElement>;
  /** Enable automatic plot resizing when container size changes @default true */
  readonly useResize?: boolean;
};

/**
 * Subset of Plotly.js module interface required by the component.
 *
 * This type ensures that only the necessary Plotly.js functions are used,
 * allowing for tree-shaking and compatibility with different Plotly.js bundles.
 *
 * It names the functions and leaves their figure arguments open, so it accepts a module
 * whatever its types are: @types/plotly.js, the types Plotly.js ships itself from version 4,
 * or none.
 *
 * @example
 * ```tsx
 * import Plotly from 'plotly.js-dist-min';
 * import { createPlotComponent } from '@dschz/solid-plotly';
 *
 * const Plot = createPlotComponent(Plotly);
 * ```
 */
export type PlotlyModule = {
  newPlot(root: HTMLElement, ...figure: never[]): Promise<unknown>;
  react(root: HTMLElement, ...figure: never[]): Promise<unknown>;
  purge(root: HTMLElement): void;
  readonly Plots: { resize(root: HTMLElement): unknown };
};

/**
 * Loads a Plotly.js module on demand: a dynamic import, typically. The module is requested when
 * the first plot draws, in the browser only, and once per component factory.
 *
 * @example
 * ```tsx
 * const Plot = createPlotComponent(() => import('plotly.js-dist-min'));
 * ```
 */
export type PlotlyLoader = () => Promise<PlotlyModule | { readonly default: PlotlyModule }>;

/** The Plot component {@link createPlotComponent} returns. */
export type PlotComponent = (props: PlotProps) => JSX.Element;

type Listener = (event: never) => unknown;

/**
 * A plot's element with the emitter Plotly puts on it (Node's `EventEmitter`). @types/plotly.js
 * declares `on` one event at a time and leaves `removeListener` out.
 */
type PlotElement = PlotlyHTMLElement & {
  on(event: PlotlyEventName, listener: Listener): void;
  removeListener(event: PlotlyEventName, listener: Listener): void;
};

type Figure = {
  readonly data: PlotlyData[];
  readonly layout: PlotlyLayout;
  readonly config: PlotlyConfig;
  readonly frames: PlotlyFrame[] | undefined;
};

/**
 * The calls the component makes, as Plotly implements them. `newPlot` and `react` take a figure
 * object, the form that carries frames, and `Plots.resize` returns a promise; @types/plotly.js
 * declares the positional form and `void`.
 */
type PlotlyApi = {
  newPlot(root: HTMLElement, figure: Figure): Promise<PlotElement>;
  react(root: HTMLElement, figure: Figure): Promise<PlotElement>;
  purge(root: HTMLElement): void;
  readonly Plots: { resize(root: HTMLElement): Promise<unknown> };
};

/** An error Plotly raised outside of Solid's graph, on its way to the nearest `<Errored>`. */
type Failure = { readonly error: Error; thrown: boolean };

const DEFAULT_ID = "solid-plotly";

const DEFAULT_STYLE: JSX.CSSProperties = { position: "relative", display: "inline-block" };

const toApi = (module: PlotlyModule | { readonly default: PlotlyModule }): PlotlyApi =>
  ("newPlot" in module ? module : module.default) as unknown as PlotlyApi;

/**
 * The `data` prop, reading as `none` while its async source has never produced a value instead
 * of holding whatever reads it, so the plot's frame can be drawn while the traces first load.
 * Once loaded, a refetch keeps the previous traces until the new ones land.
 *
 * Client-only, and `transparent` (outside the hydration id scheme, which the server's ids must
 * match): a hydrated memo adopts its server value a tick late, so with traces the server sent
 * along the empty frame would be drawn first. Computed live, it reads them at once. The server
 * has no first-load window anyway: it waits for the traces, as it does for every async value.
 */
const createData = (
  read: Accessor<PlotlyData[] | undefined>,
  none: PlotlyData[],
): Accessor<PlotlyData[]> => {
  const data = () => read() ?? none;
  if (isServer) return data;

  const loaded = createMemo(data, { loadingValue: none, transparent: true });
  return loaded;
};

/**
 * Factory function that creates a Plot component bound to a specific Plotly.js module.
 *
 * This approach allows users to choose their preferred Plotly.js bundle (full, basic, minimal)
 * while keeping the library agnostic to specific Plotly.js dependencies.
 *
 * @param plotly - Plotly.js module containing required methods (newPlot, react, purge, Plots),
 * or a function that loads one (`() => import('plotly.js-dist-min')`)
 * @returns A SolidJS component that renders interactive Plotly charts
 *
 * @example
 * ```tsx
 * import Plotly from 'plotly.js-dist-min';
 * import { createPlotComponent } from '@dschz/solid-plotly';
 *
 * const Plot = createPlotComponent(Plotly);
 *
 * function MyChart() {
 *   const data = [{ x: [1, 2, 3], y: [1, 4, 2], type: 'scatter' }];
 *   return <Plot data={data} useResize={true} />;
 * }
 * ```
 *
 * @example
 * Loading Plotly.js on demand, which also keeps it out of a server bundle:
 * ```tsx
 * const Plot = createPlotComponent(() => import('plotly.js-dist-min'));
 * ```
 *
 * @remarks
 * - The returned component uses SolidJS fine-grained reactivity for optimal performance
 * - Automatically handles plot initialization, updates, and cleanup
 * - Supports all Plotly.js event handlers through props
 * - Includes built-in resize handling when useResize is enabled
 * - Async data works: `data` can come from an async memo
 */
export const createPlotComponent = (plotly: PlotlyModule | PlotlyLoader): PlotComponent => {
  let api = typeof plotly === "function" ? undefined : toApi(plotly);
  let loading: Promise<PlotlyApi> | undefined;

  // One request per factory, shared by every plot that waits for it. A failed one is forgotten,
  // so the next draw asks again.
  const load = (loader: PlotlyLoader): Promise<PlotlyApi> =>
    (loading ??= loader().then(
      (module) => (api = toApi(module)),
      (error: unknown) => {
        loading = undefined;
        throw error;
      },
    ));

  return (props: PlotProps): JSX.Element => {
    let container!: HTMLDivElement;
    // The plot, once Plotly has drawn it for the first time.
    let plot: PlotElement | undefined;
    // The Plotly that has been asked to draw into the container, and so has to purge it.
    let drawnWith: PlotlyApi | undefined;
    let disposed = false;

    // The figure the props describe, and the one to draw next. Plotly draws asynchronously, one
    // call at a time: a figure that arrives meanwhile waits in `queued`, and replaces one that
    // was already waiting.
    let latest: Figure | undefined;
    let queued: Figure | undefined;
    let drawing = false;

    let resize = true;
    let observer: ResizeObserver | undefined;

    let handled: readonly PlotComponentEventName[] = [];
    const listeners = new Map<PlotComponentEventName, Listener>();

    const [failure, setFailure] = createSignal<Failure>();

    // This plot's own empty list: Plotly keeps the array it is given as the plot's data, and
    // adds to it (`Plotly.addTraces`).
    const data = createData(() => props.data, []);

    /**
     * Hands a Plotly error to `onError`, or sends it on its way to the nearest `<Errored>`.
     * Answers whether `onError` took it.
     */
    const fail = (error: Error): boolean => {
      const onError = props.onError;
      const [thrown] = onError ? tryCatch(() => onError(error)) : [error];
      if (!thrown) return true;

      setFailure({ error: thrown, thrown: false });
      return false;
    };

    const syncEvents = (element: PlotElement) => {
      for (const name of handled) {
        if (listeners.has(name)) continue;
        // Looks its handler up when the event fires, so a handler that changes is never stale.
        // What the handler returns goes back to Plotly: `false` cancels some events.
        const listener: Listener = (event) => props[name]?.(event);
        listeners.set(name, listener);
        element.on(convertComponentEventNameToPlotlyEventName(name), listener);
      }
      for (const [name, listener] of listeners) {
        if (handled.includes(name)) continue;
        listeners.delete(name);
        element.removeListener(convertComponentEventNameToPlotlyEventName(name), listener);
      }
    };

    const syncResize = (element: PlotElement, Plotly: PlotlyApi) => {
      if (!resize) {
        observer?.disconnect();
        observer = undefined;
        return;
      }
      if (observer) return;

      const watching = new ResizeObserver(([entry]) => {
        // No box: the plot is not displayed (`display: none` on it or above it). There is nothing
        // to fit, and Plotly rejects a resize of a plot that is not displayed.
        if (!entry || (entry.contentRect.width === 0 && entry.contentRect.height === 0)) return;

        void tryCatch(async () => Plotly.Plots.resize(element)).then(([error]) => {
          // Unless resizing was turned off, or the plot unmounted, in the meantime.
          if (error && observer === watching) fail(error);
        });
        props.onResize?.();
      });
      observer = watching;
      watching.observe(container);
    };

    const update = async (Plotly: PlotlyApi, element: PlotElement, figure: Figure) => {
      // Handed no frames, Plotly keeps the ones it has: an empty list is what removes them.
      const next =
        figure.frames || getFigureData(element).frames.length === 0
          ? figure
          : { ...figure, frames: [] };

      const updated = await Plotly.react(container, next);
      // When the config changed, Plotly draws the plot anew and leaves the frames out. With the
      // config now in place, a second call adds them.
      if (next.frames?.length && getFigureData(updated).frames.length === 0) {
        return Plotly.react(container, next);
      }
      return updated;
    };

    const drawFigure = async (figure: Figure) => {
      const Plotly = api ?? (await load(plotly as PlotlyLoader));
      if (disposed) return;

      if (plot) {
        const element = await update(Plotly, plot, figure);
        if (disposed) return;

        syncEvents(element);
        props.onUpdate?.(getFigureData(element), element);
        return;
      }

      drawnWith = Plotly;
      const element = await Plotly.newPlot(container, figure);
      if (disposed) return;

      plot = element;
      syncEvents(element);
      syncResize(element, Plotly);
      props.onInitialized?.(getFigureData(element), element);
    };

    const draw = async () => {
      drawing = true;
      while (queued && !disposed) {
        const figure = queued;
        queued = undefined;
        const [error] = await tryCatch(drawFigure(figure));
        // An error on its way to <Errored> ends the drawing: nothing is drawn behind a fallback.
        // The boundary's reset() draws again.
        if (error && !disposed && !fail(error)) queued = undefined;
      }
      drawing = false;
    };

    const schedule = (figure: Figure) => {
      queued = figure;
      if (!drawing) void draw();
    };

    // Draws the plot on its first run and updates it on later ones. Effects run once the
    // container is connected (Plotly measures it) and wait for async props.
    createEffect(
      () => {
        const resizing = props.useResize ?? true;
        return {
          resizing,
          figure: {
            data: data(),
            layout: resizing ? { ...props.layout, autosize: true } : (props.layout ?? {}),
            config: resizing ? { ...props.config, responsive: true } : (props.config ?? {}),
            frames: props.frames,
          } satisfies Figure,
        };
      },
      {
        // Untracked: Plotly runs user callbacks inside these calls, and a signal read in one is a
        // one-time read, not a missed dependency.
        effect: (next) =>
          untrack(() => {
            resize = next.resizing;
            if (plot && drawnWith) syncResize(plot, drawnWith);

            latest = next.figure;
            schedule(next.figure);
          }),
        // A rejected async prop goes to the nearest <Errored> instead of being logged and skipped.
        error: (error) => {
          throw error;
        },
      },
    );

    // An error Plotly raised after the effect above had returned. Thrown from an effect, it
    // reaches the nearest <Errored>, whose reset() runs this effect again: that run draws what
    // the props describe by then. An effect of its own, so that a prop that is pending
    // meanwhile cannot hold the error back.
    createEffect(failure, (current) => {
      if (!current) return;
      if (!current.thrown) {
        current.thrown = true;
        throw current.error;
      }
      if (latest) schedule(latest);
    });

    // Which events have a handler. The listeners are attached once the plot exists, and never
    // while Plotly is drawing: it sets its emitter aside and puts it back when a draw replaces
    // the plot, so a listener changed meanwhile would be lost or doubled.
    createEffect(
      () => PLOT_COMPONENT_EVENT_NAMES.filter((name) => props[name] !== undefined),
      (names) => {
        handled = names;
        if (plot && !drawing) syncEvents(plot);
      },
    );

    onCleanup(() => {
      disposed = true;
      observer?.disconnect();
      observer = undefined;

      const element = plot;
      const onPurge = props.onPurge;
      const [error] = tryCatch(() => element && onPurge?.(getFigureData(element), element));
      // Whatever onPurge did, and also when the first draw has not finished: Plotly has its
      // hands on the container by then.
      drawnWith?.purge(container);
      if (error) throw error;
    });

    return (
      <div
        ref={[(el) => (container = el), props.ref]}
        id={props.id ?? DEFAULT_ID}
        class={props.class}
        style={props.style ?? DEFAULT_STYLE}
      />
    );
  };
};
