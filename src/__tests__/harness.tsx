import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, flush } from "solid-js";
import { type Mock, onTestFinished, vi } from "vitest";

import { createPlotComponent } from "../createPlotComponent";
import type { PlotlyData, PlotlyFrame, PlotlyLayout } from "../types";

export type Figure = {
  readonly data: PlotlyData[];
  readonly layout: PlotlyLayout;
  readonly config: object;
  readonly frames: PlotlyFrame[] | undefined;
};

type Listener = (payload: unknown) => unknown;

export const scatter = (...y: number[]): PlotlyData[] => [{ type: "scatter", y }];

/** What Plotly makes of the container: the figure it drew, and an emitter. */
const toPlotElement = (container: HTMLElement, listeners: Map<string, Set<Listener>>) =>
  Object.assign(container, {
    on: (event: string, listener: Listener) => {
      listeners.set(event, (listeners.get(event) ?? new Set()).add(listener));
    },
    removeListener: (event: string, listener: Listener) => {
      listeners.get(event)?.delete(listener);
    },
  });

/**
 * A Plot component over a fake Plotly that behaves as the real one does where the component can
 * tell: `newPlot` and `react` answer asynchronously with the container, carrying the figure and
 * an emitter; `relayout` emits its event before it answers; `purge` strips everything off again.
 */
export const setup = () => {
  const listeners = new Map<string, Set<Listener>>();
  /** Whether the container was in the document for each `newPlot` call. */
  const connected: boolean[] = [];

  const emit = (event: string, payload?: unknown) =>
    [...(listeners.get(event) ?? [])].map((listener) => listener(payload));

  const drawn = (container: HTMLElement, figure: Figure) =>
    Object.assign(toPlotElement(container, listeners), {
      data: figure.data,
      layout: figure.layout,
      _transitionData: { _frames: figure.frames ?? [] },
    });

  const Plotly = {
    newPlot: vi.fn(async (container: HTMLElement, figure: Figure) => {
      connected.push(container.isConnected);
      return drawn(container, figure);
    }),
    react: vi.fn(async (container: HTMLElement, figure: Figure) => drawn(container, figure)),
    relayout: vi.fn(async (container: HTMLElement, update: Record<string, unknown>) => {
      emit("plotly_relayout", update);
      return container;
    }),
    purge: vi.fn((_container: HTMLElement) => listeners.clear()),
  };

  return {
    Plot: createPlotComponent(Plotly),
    Plotly,
    /** The container as Plotly hands it back once it has drawn `figure` in it. */
    drawn,
    connected,
    /** Fires a Plotly event; answers with what each listener returned. */
    emit,
    listenerCount: (event: string) => listeners.get(event)?.size ?? 0,
  };
};

/** The figure a `newPlot` or `react` call was given. */
export const figureOf = (
  mock: Mock<(container: HTMLElement, figure: Figure) => unknown>,
  call = 0,
) => mock.mock.calls[call]![1];

/** Animation frames that come when the test says so, for this test. */
export const stubFrames = () => {
  const requested = new Map<number, FrameRequestCallback>();
  let handles = 0;

  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    requested.set(++handles, callback);
    return handles;
  });
  vi.stubGlobal("cancelAnimationFrame", (handle: number) => requested.delete(handle));

  return {
    /** How many frames have been asked for and not come yet. */
    get requested() {
      return requested.size;
    },
    /** The next frame comes. */
    next: () => {
      const callbacks = [...requested.values()];
      requested.clear();
      for (const callback of callbacks) callback(performance.now());
    },
  };
};

/**
 * Elements that are displayed or not as the test says, for this test, with the observers a
 * browser tells about it. (jsdom lays nothing out, and has none of the three.)
 */
export const stubDisplay = () => {
  let displayed = true;
  const watching = new Set<Observer>();

  class Observer {
    constructor(readonly notify: () => void) {}

    observe() {
      watching.add(this);
    }

    disconnect() {
      watching.delete(this);
    }
  }

  vi.stubGlobal("ResizeObserver", Observer);
  vi.stubGlobal("IntersectionObserver", Observer);
  Object.defineProperty(Element.prototype, "checkVisibility", {
    configurable: true,
    value: () => displayed,
  });
  onTestFinished(() => {
    Reflect.deleteProperty(Element.prototype, "checkVisibility");
  });

  /** What an observer does when it starts, and whenever the box it watches changes. */
  const notify = () => {
    for (const observer of [...watching]) observer.notify();
  };

  return {
    /** How many observers are waiting for an element to be displayed. */
    get watching() {
      return watching.size;
    },
    notify,
    hide: () => {
      displayed = false;
    },
    show: () => {
      displayed = true;
      notify();
    },
  };
};

/** Lets everything that is already settled run its course: promise chains of any length. */
export const settled = () => {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  setTimeout(resolve);
  return promise;
};

/** An async source whose requests the test settles by hand. */
export const createSource = <T,>() => {
  const requests: PromiseWithResolvers<T>[] = [];
  const [request, setRequest] = createSignal(0);
  const value = createMemo(() => {
    request();
    const pending = Promise.withResolvers<T>();
    requests.push(pending);
    return pending.promise;
  });
  return {
    value,
    refetch: () => {
      setRequest((n) => n + 1);
      // Solid 2 applies writes on the next flush; drain it so the new request exists.
      flush();
    },
    /** The request in flight. */
    get current() {
      return requests.at(-1)!;
    },
    get count() {
      return requests.length;
    },
  };
};

/** An `<Errored>` fallback that shows the message and hands out `reset`. */
export const createFallback = () => {
  let reset!: () => void;
  return {
    fallback: (error: () => unknown, onReset: () => void): JSX.Element => {
      reset = onReset;
      return <p>{(error() as Error).message}</p>;
    },
    reset: () => reset(),
  };
};
