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

import { PLOT_COMPONENT_EVENT_NAMES, PLOTLY_UPDATE_EVENT_NAMES } from "./constants";
import { copyOf, isEqual, rangeChanges } from "./layout";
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
  /**
   * Layout configuration for axes, title, margins, etc. Plotly.js gets a copy of it, so the
   * object you pass is never written to.
   * @default {}
   */
  readonly layout?: PlotlyLayout;
  /** Callback fired when the plot is first drawn @default undefined */
  readonly onInitialized?: UpdateFigureCallback;
  /** Callback fired before the plot is purged, when the component unmounts @default undefined */
  readonly onPurge?: UpdateFigureCallback;
  /**
   * Callback fired when the figure has changed: after the plot has been updated for new data,
   * layout, config or frames, and after Plotly.js has changed it itself (a zoom, a pan, a legend
   * click, an updatemenu button, an animation).
   * @default undefined
   */
  readonly onUpdate?: UpdateFigureCallback;
  /** Callback fired when Plotly.js has resized the plot to its container @default undefined */
  readonly onResize?: () => void;
  /**
   * Callback fired when Plotly fails to load, draw or update the plot. Without it, the error
   * goes to the nearest `<Errored>` boundary.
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
  relayout(root: HTMLElement, ...update: never[]): Promise<unknown>;
  purge(root: HTMLElement): void;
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
 * A plot's element with the emitter Plotly puts on it (Node's `EventEmitter`). Plotly's types
 * declare `on` one event at a time and leave `removeListener` out.
 */
type PlotElement = PlotlyHTMLElement & {
  on(event: PlotlyEventName, listener: Listener): void;
  removeListener(event: PlotlyEventName, listener: Listener): void;
};

/** What the props describe. */
type Figure = {
  readonly data: PlotlyData[];
  /** The `layout` prop as it is. Plotly never gets this object: see {@link copyOf}. */
  readonly layout: PlotlyLayout;
  readonly config: PlotlyConfig | undefined;
  readonly frames: PlotlyFrame[] | undefined;
  readonly resizing: boolean;
};

/** A figure as Plotly takes it. */
type DrawnFigure = {
  readonly data: PlotlyData[];
  readonly layout: PlotlyLayout;
  readonly config: PlotlyConfig;
  readonly frames: PlotlyFrame[] | undefined;
};

/**
 * The calls the component makes, as Plotly implements them. `newPlot` and `react` take a figure
 * object, the form that carries frames; Plotly's types declare it for `newPlot` only.
 */
type PlotlyApi = {
  newPlot(root: HTMLElement, figure: DrawnFigure): Promise<PlotElement>;
  react(root: HTMLElement, figure: DrawnFigure): Promise<PlotElement>;
  relayout(root: HTMLElement, update: Record<string, unknown>): Promise<PlotElement>;
  purge(root: HTMLElement): void;
};

/** An error Plotly raised outside of Solid's graph, on its way to the nearest `<Errored>`. */
type Failure = { readonly error: Error; thrown: boolean };

const DEFAULT_ID = "solid-plotly";

const DEFAULT_STYLE: JSX.CSSProperties = { position: "relative", display: "inline-block" };

const NO_LAYOUT: PlotlyLayout = {};

const toApi = (module: PlotlyModule | { readonly default: PlotlyModule }): PlotlyApi =>
  ("newPlot" in module ? module : module.default) as unknown as PlotlyApi;

/** The layout Plotly gets for a figure: its own copy, to write into as it likes. */
const layoutFor = (figure: Figure): PlotlyLayout => {
  const layout = copyOf(figure.layout);
  if (figure.resizing) layout.autosize = true;
  return layout;
};

const configFor = (figure: Figure): PlotlyConfig =>
  figure.resizing ? { ...figure.config, responsive: true } : (figure.config ?? {});

/**
 * Whether a relayout event is Plotly resizing the plot to its container: its own relayout,
 * which asks for nothing but `autosize`.
 */
const isResize = (event: object | undefined) => {
  if (!event) return false;
  const keys = Object.keys(event);
  return keys.length === 1 && keys[0] === "autosize";
};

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
 * @param plotly - Plotly.js module containing required methods (newPlot, react, relayout,
 * purge), or a function that loads one (`() => import('plotly.js-dist-min')`)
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
 * - Resizes with its container when useResize is enabled
 * - Async data works: `data` can come from an async memo
 * - Does the least Plotly.js allows: nothing for a figure that says what the plot shows, a
 *   relayout for axis ranges, no more than one draw per frame, none while the plot is hidden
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
    // The figure the plot shows: the last one it was brought up to date with.
    let shown: Figure | undefined;
    // An animation frame the component has asked for. Nothing is drawn until it comes.
    let frame: number | undefined;
    // Stops watching for the container to be displayed, while a figure waits for that.
    let unwatch: (() => void) | undefined;
    // Whether the component itself is relayouting the plot, for an axis range from the props.
    let applying = false;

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
        // (A relayout of the component's own, for a range the props asked for, is not something
        // that happened to the plot: `onRelayout` does not hear of it.)
        const own = name === "onRelayout";
        const listener: Listener = (event) => (own && applying ? undefined : props[name]?.(event));
        listeners.set(name, listener);
        element.on(convertComponentEventNameToPlotlyEventName(name), listener);
      }
      for (const [name, listener] of listeners) {
        if (handled.includes(name)) continue;
        listeners.delete(name);
        element.removeListener(convertComponentEventNameToPlotlyEventName(name), listener);
      }
    };

    const reportUpdate = (element: PlotElement) =>
      props.onUpdate?.(getFigureData(element), element);

    const react = async (Plotly: PlotlyApi, element: PlotElement, figure: DrawnFigure) => {
      // Handed no frames, Plotly keeps the ones it has: an empty list is what removes them.
      const next =
        figure.frames || getFigureData(element).frames.length === 0
          ? figure
          : { ...figure, frames: [] };

      const updated = await Plotly.react(container, next);
      // When the config changed, Plotly draws the plot anew and leaves the frames out. With the
      // config now in place, a second call adds them.
      if (next.frames?.length && getFigureData(updated).frames.length === 0) {
        await Plotly.react(container, next);
      }
    };

    /**
     * Brings the plot up to date with a figure, by the least Plotly offers for the difference.
     * Answers whether anything was done to the plot.
     */
    const update = async (Plotly: PlotlyApi, element: PlotElement, figure: Figure) => {
      const previous = shown;
      // Not the figure the plot shows until Plotly has taken it.
      shown = undefined;

      // How the layout differs from the one the plot was given last: in the ranges of its axes
      // (or not at all, when there are none to change), or in anything else (`undefined`). The
      // layout the plot holds, as `onUpdate` hands it out, is no change either.
      const ranges =
        !previous || figure.resizing !== previous.resizing
          ? undefined
          : figure.layout === previous.layout || figure.layout === element.layout
            ? {}
            : rangeChanges(previous.layout, figure.layout);
      const sameLayout = ranges !== undefined && Object.keys(ranges).length === 0;
      const sameOtherwise =
        previous !== undefined &&
        figure.data === previous.data &&
        figure.frames === previous.frames &&
        isEqual(figure.config, previous.config);

      // The plot shows this figure already: Plotly would go through all of it to find that out.
      if (sameLayout && sameOtherwise) return false;

      if (ranges && sameOtherwise) {
        // Ranges alone: Plotly skips its pass over every trace, and redraws those axes only.
        applying = true;
        const [error] = await tryCatch(Plotly.relayout(container, ranges));
        applying = false;
        if (error) throw error;
        return true;
      }

      await react(Plotly, element, {
        data: figure.data,
        // A layout that says what the last one said changes nothing in the one the plot holds,
        // which has what the user did to the plot since: the range zoomed to, for one.
        layout: sameLayout ? element.layout : layoutFor(figure),
        config: configFor(figure),
        frames: figure.frames,
      });
      return true;
    };

    const drawFigure = async (figure: Figure) => {
      const Plotly = api ?? (await load(plotly as PlotlyLoader));
      if (disposed) return;

      if (plot) {
        const element = plot;
        const changed = await update(Plotly, element, figure);
        if (disposed) return;

        shown = figure;
        syncEvents(element);
        if (changed) reportUpdate(element);
        return;
      }

      drawnWith = Plotly;
      const element = await Plotly.newPlot(container, {
        data: figure.data,
        layout: layoutFor(figure),
        config: configFor(figure),
        frames: figure.frames,
      });
      if (disposed) return;

      plot = element;
      shown = figure;
      syncEvents(element);
      // What Plotly does to the figure itself. Its draws for the component do not emit these
      // (but for the relayout of ranges, which `applying` covers), so a prop change is
      // reported once.
      const changed = (event?: object) => {
        if (applying) return;
        if (isResize(event)) props.onResize?.();
        else reportUpdate(element);
      };
      for (const event of PLOTLY_UPDATE_EVENT_NAMES) element.on(event, changed);
      props.onInitialized?.(getFigureData(element), element);
    };

    /**
     * Whether the container is displayed. Plotly measures it, and the text it draws, so a plot
     * drawn into a container that is not displayed comes out wrong, and nobody sees it anyway.
     * (Safari before 17.4 cannot tell: there, every draw goes ahead.)
     */
    const displayed = () => container.checkVisibility?.() ?? true;

    const onFrame = () => {
      frame = undefined;
      pump();
    };

    /** Draws the figure that waits once the container is displayed. */
    const drawWhenDisplayed = () => {
      if (unwatch) return;

      const check = () => {
        if (!displayed()) return;
        unwatch?.();
        // On the next frame, not from in here: Plotly starts an observer of its own on the
        // container when it draws, and one started while observers are being told is an error
        // to the browser ("ResizeObserver loop completed with undelivered notifications").
        frame ??= requestAnimationFrame(onFrame);
      };
      // A container that is displayed again gets its box back, which the first of these sees.
      // One that has no size of its own yet has none to get back: the second sees it come
      // into view.
      const resized = new ResizeObserver(check);
      const seen = new IntersectionObserver(check);
      resized.observe(container);
      seen.observe(container);
      unwatch = () => {
        resized.disconnect();
        seen.disconnect();
        unwatch = undefined;
      };
    };

    /** Draws the figure that waits, when nothing stands in the way. */
    const pump = () => {
      if (!queued || drawing || frame !== undefined || disposed) return;
      if (!displayed()) {
        drawWhenDisplayed();
        return;
      }

      const figure = queued;
      queued = undefined;
      // No more than one draw per frame: only the last figure of a frame is ever painted, so
      // one that arrives before the next frame waits for it. (No frames come while the page is
      // in the background, and so no draws either.)
      frame = requestAnimationFrame(onFrame);
      void draw(figure);
    };

    const draw = async (figure: Figure) => {
      drawing = true;
      const [error] = await tryCatch(drawFigure(figure));
      drawing = false;
      // An error on its way to <Errored> ends the drawing: nothing is drawn behind a fallback.
      // The boundary's reset() draws again.
      if (error && !disposed && !fail(error)) queued = undefined;
      pump();
    };

    const schedule = (figure: Figure) => {
      queued = figure;
      pump();
    };

    // Draws the plot on its first run and updates it on later ones. Effects run once the
    // container is connected and wait for async props.
    createEffect(
      (): Figure => ({
        data: data(),
        layout: props.layout ?? NO_LAYOUT,
        config: props.config,
        frames: props.frames,
        resizing: props.useResize ?? true,
      }),
      {
        // Untracked: Plotly runs user callbacks inside these calls, and a signal read in one is a
        // one-time read, not a missed dependency.
        effect: (figure) =>
          untrack(() => {
            latest = figure;
            schedule(figure);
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
      if (frame !== undefined) cancelAnimationFrame(frame);
      unwatch?.();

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
