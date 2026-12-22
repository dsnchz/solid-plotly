<p align="center">
  <img width="100%" src="https://assets.solidjs.com/banner?type=Ecosystem&background=tiles&project=solid-plotly" alt="solid-plotly">
</p>

# @dschz/solid-plotly

[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![SolidJS](https://img.shields.io/badge/solid--js-2.0.0+-blue)](https://github.com/solidjs/solid)
[![Plotly.js](https://img.shields.io/badge/plotly.js-4.1.0+-orange)](https://github.com/plotly/plotly.js)
[![npm](https://img.shields.io/npm/v/@dschz/solid-plotly?color=blue)](https://www.npmjs.com/package/@dschz/solid-plotly)
[![Bundle Size](https://img.shields.io/bundlephobia/minzip/@dschz/solid-plotly)](https://bundlephobia.com/package/@dschz/solid-plotly)
[![JSR](https://jsr.io/badges/@dschz/solid-plotly/score)](https://jsr.io/@dschz/solid-plotly)
[![CI](https://github.com/dsnchz/solid-plotly/actions/workflows/ci.yaml/badge.svg)](https://github.com/dsnchz/solid-plotly/actions/workflows/ci.yaml)
[![Discord](https://img.shields.io/badge/Discord-%235865F2.svg?logo=discord&logoColor=white)](https://discord.gg/XUVHnhsHKK)

> 📊 SolidJS wrapper for [Plotly.js](https://plotly.com/javascript/): a reactive `<Plot>` component over the Plotly.js bundle of your choice.

**[Open the live playground →](https://dsnchz.github.io/solid-plotly/)**

## ✨ Features

- ✅ Fully reactive SolidJS 2.0 wrapper around Plotly.js: `data`, `layout`, `config` and `frames` are props, and a change updates the plot in place
- 🏭 Bring your own Plotly.js: the full bundle or a partial one, imported up front or loaded on demand
- ⏳ Async-ready: pass pending async data straight in. The plot's frame is drawn until the data lands, and the plot keeps its traces during a refetch
- 🚧 Works with `<Loading>` and `<Errored>`: a failed load goes to your error boundary, and a retry brings the same plot back
- 🖥️ Server-rendering ready: the container renders on the server; Plotly.js loads and draws in the browser
- 📱 Responsive by default: the plot follows the size of its container
- 🎪 30 Plotly.js events as typed handler props
- 💻 TypeScript support out of the box, typed on the types Plotly.js 4 ships

## 📦 Installation

```bash
npm install solid-js @solidjs/web plotly.js-dist-min @dschz/solid-plotly
pnpm install solid-js @solidjs/web plotly.js-dist-min @dschz/solid-plotly
yarn add solid-js @solidjs/web plotly.js-dist-min @dschz/solid-plotly
bun install solid-js @solidjs/web plotly.js-dist-min @dschz/solid-plotly
```

Requires Solid 2.0 (`solid-js` and `@solidjs/web` `^2.0.0`) and Plotly.js 4 (`plotly.js-dist-min ^4.1.0`, the first release that ships its own types), with `"jsx": "preserve"` and `"jsxImportSource": "@solidjs/web"` in your tsconfig. On Solid 1.x or Plotly.js 3, use `@dschz/solid-plotly@^0.1` (see [Migrating from 0.1.x to 1.0](#-migrating-from-01x-to-10)).

`plotly.js-dist-min` is a peer dependency because the library's types come from it. The Plotly.js that draws your plots is the one you hand to the factory, which can be another bundle (see [Choosing a Plotly.js bundle](#choosing-a-plotlyjs-bundle)).

The [JSR package](https://jsr.io/@dschz/solid-plotly) (`npx jsr add @dschz/solid-plotly`, `deno add jsr:@dschz/solid-plotly`) is the same compiled browser build with the same API and types. JSR has no export conditions, so it lacks the `solid` condition that server rendering compiles from: for SSR, install from npm. JSR versions up to 0.1.3 published uncompiled TSX source.

## 🚀 Quick Start

Create a component from a Plotly.js module, once, at module level:

```tsx
import Plotly from "plotly.js-dist-min";
import { createSignal } from "solid-js";
import { createPlotComponent, type PlotlyData } from "@dschz/solid-plotly";

const Plot = createPlotComponent(Plotly);

const SalesChart = () => {
  const [sales, setSales] = createSignal([20, 14, 23, 25]);
  const data = (): PlotlyData[] => [
    { type: "bar", x: ["Q1", "Q2", "Q3", "Q4"], y: sales(), name: "Sales" },
  ];

  return (
    <>
      <Plot
        data={data()}
        layout={{ title: { text: "Quarterly Sales" } }}
        style={{ width: "100%", height: "400px" }}
        onClick={(event) => console.log("Clicked:", event.points)}
      />
      <button onClick={() => setSales((values) => values.map((value) => value * 1.1))}>
        Grow 10%
      </button>
    </>
  );
};
```

The plot is drawn once the component is mounted. Clicking the button updates it in place with [`Plotly.react`](https://plotly.com/javascript/plotlyjs-function-reference/#plotlyreact); unmounting the component purges it.

### Loading Plotly.js on demand

Plotly.js is large: `plotly.js-dist-min` is about 4.8 MB minified (1.5 MB gzipped). Hand the factory a function that imports it, and your bundler splits it into its own chunk, fetched when the first plot draws:

```tsx
import { createPlotComponent } from "@dschz/solid-plotly";

const Plot = createPlotComponent(() => import("plotly.js-dist-min"));
```

- The module is requested once per factory, by the first plot that draws, and shared by every plot the component renders.
- Until it arrives the container is rendered empty, so give it a size.
- A failed request is an error like any other Plotly.js failure (see [Errors](#errors-and-errored)), and the next draw or retry requests it again.
- The function is never called on the server, which makes this the form to use with [server rendering](#️-server-side-rendering).

### Choosing a Plotly.js bundle

The factory takes any Plotly.js 4 module that has `newPlot`, `react`, `purge` and `Plots.resize`.

| Package                                                                        | Contents                                                                                | Types |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ----- |
| `plotly.js-dist-min`                                                           | Every trace type, minified                                                              | ✅    |
| `plotly.js-dist`                                                               | Every trace type, unminified                                                            | ✅    |
| `plotly.js`                                                                    | The source package, for custom builds                                                   | ✅    |
| `plotly.js-basic-dist-min`                                                     | `scatter`, `bar` and `pie` (about a quarter of the size)                                | ❌    |
| `plotly.js-cartesian-dist-min`                                                 | The cartesian trace types                                                               | ❌    |
| `plotly.js-finance-dist-min`, `-geo-`, `-gl2d-`, `-gl3d-`, `-map-`, `-strict-` | [Other partial bundles](https://github.com/plotly/plotly.js/blob/master/dist/README.md) | ❌    |

The partial bundles ship no types. Declare the one you use with the types of `plotly.js-dist-min`, which is already installed as this library's peer:

```ts
// plotly.d.ts
declare module "plotly.js-basic-dist-min" {
  import Plotly from "plotly.js-dist-min";
  export default Plotly;
}
```

```tsx
const Plot = createPlotComponent(() => import("plotly.js-basic-dist-min"));
```

## ⚡ Reactivity

Props are tracked one by one. A change updates the plot in place; it is never created a second time.

| Change                                                        | What happens                                                                                                                          |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `data`, `layout`, `config`, `frames`                          | `Plotly.react(element, { data, layout, config, frames })` with all current values, then `onUpdate`                                    |
| `useResize`                                                   | The same update (it changes `layout.autosize` and `config.responsive`), and resizing starts or stops                                  |
| An event handler (`onClick`, ...)                             | The new handler is called from the next event on; a handler that is added or removed is attached or detached. The plot is not redrawn |
| `id`, `class`, `style`                                        | The container element only; the plot is not touched                                                                                   |
| `ref`                                                         | Read once, when the container is created                                                                                              |
| `onInitialized`, `onUpdate`, `onPurge`, `onResize`, `onError` | Read when they are called                                                                                                             |
| Unmounting the component                                      | `onPurge`, then `Plotly.purge(element)`                                                                                               |

- Writes made in the same tick are applied together, as one `Plotly.react` (Solid 2.0 batches writes until the next microtask).
- Plotly.js draws asynchronously. A change made while it is drawing waits for that draw to finish; when several arrive meanwhile, only the latest is drawn.
- Plotly.js compares traces by the identity of their arrays: a changed `x` or `y` must be a new array (or bump [`layout.datarevision`](https://plotly.com/javascript/reference/layout/#layout-datarevision)). Arrays mutated in place are not redrawn.
- Signals read in a callback or an event handler are read once, without tracking.

### Stores

A store passed as a prop is read by Plotly.js outside of Solid's tracking, so writes inside the store do not reach the plot on their own. Read it with `deep`, which tracks every nested value:

```tsx
import { createStore, deep } from "solid-js";

const [state, setState] = createStore<{ traces: PlotlyData[] }>({
  traces: [{ type: "scatter", y: [1, 2, 3] }],
});

<Plot data={deep(state.traces)} />;
```

## ⏳ Async Data

Pass async values straight in. The plot's frame is drawn at once, and the traces are added when they land:

```tsx
import { createMemo, Errored } from "solid-js";

const data = createMemo(() => fetchTraces(symbol())); // returns a Promise

<Errored fallback={(error, reset) => <button onClick={reset}>Retry ({String(error())})</button>}>
  <Plot data={data()} layout={{ title: { text: symbol() } }} />
</Errored>;
```

- **First load.** While `data` loads, the plot is drawn without traces: the frame your `layout` describes (title, axes, annotations). `onInitialized` is called for that frame, and `onUpdate` when the traces arrive in it. An empty Plotly.js plot shows cartesian axes; for a plot that has none (a pie, a map), hide them in the layout (`xaxis: { visible: false }`) or use a boundary instead (below).
- **Refetch.** The plot keeps its traces until the new ones land. For an indicator of your own, `isPending(() => data())` is true while a refetch is on the way. Read it under a `<Loading>`: before the first value it suspends, like any read of the value outside the plot.
- **Anything inside `data` counts.** With `data={[{ type: "scatter", y: points() }]}`, pending `points()` are pending data.
- **Other props.** A pending `layout`, `config` or `frames` delays drawing the plot until it has a value. Until then the container is rendered empty, so give it a size.

### Where a `<Loading>` boundary goes

The plot has no children, so there is no boundary to place inside it. Whether a `<Loading>` around the plot shows its fallback depends on where the async value is read.

| You write                                                                                                       | While the first value loads                                                            |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `<Plot data={data()} />`, with or without a `<Loading>` around it                                               | The plot's frame, without traces. A surrounding `<Loading>` does not show its fallback |
| `<Loading fallback={<Spinner />}>`<br>`<Show when={data()}>{(d) => <Plot data={d()} />}</Show>`<br>`</Loading>` | The fallback. The plot is drawn when the value lands, with its traces from the start   |

- The plot reads its props in an effect, and effects never suspend a boundary. `id`, `class` and `style` are the exception: Solid renders them, so a pending value there does suspend.
- After the first load a boundary does not show its fallback again, so both forms keep the plot on screen during a refetch.
- A plot under a boundary that something else suspends is drawn when the boundary resolves, in a container that is in the document.

### Errors and `<Errored>`

- A rejected async prop, on first load or on a refetch, goes to the nearest `<Errored>`, whose fallback replaces the plot.
- So does an error from Plotly.js while it loads, draws, updates or resizes the plot, unless you pass `onError`: with `onError`, the error goes to your callback and the plot stays where it is. (An `onError` that throws sends what it threw to the boundary.)
- The plot is not purged while the fallback is shown. `reset()` asks a failed source again, or repeats the draw that failed, and the same container is back with the plot in it. The plot is purged when the component unmounts.
- With no `<Errored>` above the plot and no `onError`, Solid halts the app (`REACTIVITY_HALTED`), as it does for any unhandled error. Give every plot one or the other.

## 🖥️ Server-Side Rendering

The component renders on the server and hydrates. Plotly.js draws into the DOM, so the plot itself is created in the browser: the server renders its container (`<div>` with your `id`, `class` and `style`), and after hydration the plot is drawn inside that same element. Give the container a size so the page does not shift when the plot appears.

Plotly.js itself cannot be imported on the server (it reads `self` as it loads), so create the component with a loader:

```tsx
const Plot = createPlotComponent(() => import("plotly.js-dist-min"));
```

- `@solidjs/vite-plugin` resolves the package's `solid` export condition and compiles the library for the server and the browser.
- Props are read on the server too, where Solid runs every effect's computation. They are not serialized, so functions in them (event handlers, callbacks) are fine.
- Async data: a streamed render waits for them and sends their values to the browser with the page, as it does for any async value, and the plot is first drawn with its traces. `renderToString` does not wait: it renders the container, and the browser draws the frame until the data land.
- `ref`, the callbacks and the event handlers run in the browser only.

Without the `solid` condition (other server setups, or the JSR package), the prebuilt build is browser-only and must not be imported on the server. Put the plot in a module of your own and load it with `clientOnly`:

```tsx
// SalesPlot.tsx
import Plotly from "plotly.js-dist-min";
import { createPlotComponent } from "@dschz/solid-plotly";

export default createPlotComponent(Plotly);
```

```tsx
import { clientOnly } from "@solidjs/web";

const SalesPlot = clientOnly(() => import("./SalesPlot"));

<SalesPlot fallback={<div style={{ height: "400px" }} />} data={data()} />;
```

## 🔧 API Reference

### `createPlotComponent(plotly)`

```tsx
import { createPlotComponent } from "@dschz/solid-plotly";
import type { PlotComponent, PlotlyLoader, PlotlyModule, PlotProps } from "@dschz/solid-plotly";
```

`plotly` is a Plotly.js module (`PlotlyModule`) or a function that loads one (`PlotlyLoader`: `() => import("plotly.js-dist-min")`). Returns the `<Plot>` component (`PlotComponent`). Call it once per bundle, at module level.

### Component props

| Prop            | Type                        | Default                                             | Description                                                                                            |
| --------------- | --------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `data`          | `PlotlyData[]`              | _(required)_                                        | The traces to plot                                                                                     |
| `layout`        | `PlotlyLayout`              | `{}`                                                | Layout: axes, title, margins, ...                                                                      |
| `config`        | `PlotlyConfig`              | `{}`                                                | Plotly.js configuration: mode bar, scroll zoom, ...                                                    |
| `frames`        | `PlotlyFrame[]`             | `undefined`                                         | Animation frames                                                                                       |
| `useResize`     | `boolean`                   | `true`                                              | Resize the plot with its container (see [Sizing](#-sizing))                                            |
| `id`            | `string`                    | `"solid-plotly"`                                    | The container's id. Give each plot its own when a page has several                                     |
| `class`         | `string`                    | `undefined`                                         | Classes for the container                                                                              |
| `style`         | `JSX.CSSProperties`         | `{ position: "relative", display: "inline-block" }` | Styles for the container. Replaces the default                                                         |
| `ref`           | `JSX.Ref<HTMLDivElement>`   | `undefined`                                         | The container: a variable, a callback, or an array of them                                             |
| `onInitialized` | `(figure, element) => void` | `undefined`                                         | The plot has been drawn for the first time                                                             |
| `onUpdate`      | `(figure, element) => void` | `undefined`                                         | The plot has been redrawn after a prop change                                                          |
| `onPurge`       | `(figure, element) => void` | `undefined`                                         | The component is unmounting; the plot is purged right after                                            |
| `onResize`      | `() => void`                | `undefined`                                         | The container changed size and the plot is being resized (with `useResize`)                            |
| `onError`       | `(error: Error) => void`    | `undefined`                                         | Plotly.js failed to load, draw, update or resize. Without it the error goes to the nearest `<Errored>` |

`figure` is `{ data, layout, frames }` as Plotly.js holds them (`PlotlyFigure`), and `element` is the plot's element (`PlotlyHTMLElement`), the handle for everything else Plotly.js can do:

```tsx
import Plotly, { type PlotlyHTMLElement } from "plotly.js-dist-min";

let plot: PlotlyHTMLElement | undefined;

<Plot data={data()} onInitialized={(_, element) => (plot = element)} />;

<button onClick={() => plot && Plotly.downloadImage(plot, { format: "png", filename: "plot" })}>
  Download
</button>;
```

### Event handlers

Each of these props listens to the Plotly.js event of the same name (`onLegendClick` to `plotly_legendclick`) and receives its payload. See the [Plotly.js event reference](https://plotly.com/javascript/plotlyjs-events/).

| Group      | Props                                                                                                    |
| ---------- | -------------------------------------------------------------------------------------------------------- |
| Pointer    | `onClick`, `onDoubleClick`, `onHover`, `onUnhover`                                                       |
| Selection  | `onSelected`, `onSelecting`, `onDeselect`                                                                |
| Changes    | `onRelayout`, `onRelayouting`, `onRestyle`, `onRedraw`, `onAutoSize`                                     |
| Legend     | `onLegendClick`, `onLegendDoubleClick`                                                                   |
| Components | `onClickAnnotation`, `onSliderChange`, `onSliderStart`, `onSliderEnd`, `onSunburstClick`                 |
| Drawing    | `onBeforePlot`, `onAfterPlot`, `onFramework`                                                             |
| Animation  | `onAnimated`, `onAnimatingFrame`, `onAnimationInterrupted`, `onTransitioning`, `onTransitionInterrupted` |
| Export     | `onBeforeExport`, `onAfterExport`                                                                        |
| Catch-all  | `onEvent`                                                                                                |

- What a handler returns goes back to Plotly.js: returning `false` from `onLegendClick`, `onLegendDoubleClick`, `onSunburstClick` or `onBeforePlot` cancels what Plotly.js would do next.
- Listeners are attached once the plot has been drawn for the first time, so `onBeforePlot` and `onAfterPlot` report redraws, not the first draw: use `onInitialized` for that.
- `onBeforePlot` receives what Plotly.js passes: one array, `[data, layout, config]`, with the arguments of the draw that is about to run (`BeforePlotArguments`). Each is `null` or `undefined` when Plotly.js redraws the plot on its own.
- For an event without a prop, attach your own listener to the element: `onInitialized={(_, element) => element.on("plotly_webglcontextlost", handler)}`.

## 📏 Sizing

With `useResize` (the default), the component sets `layout.autosize` and `config.responsive`, and resizes the plot whenever its container changes size. The plot then fills its container, so size the container:

```tsx
<Plot data={data()} style={{ width: "100%", height: "400px" }} />
<Plot data={data()} class="w-full h-96" style={{}} />
```

- The default `style` is `{ position: "relative", display: "inline-block" }`: a container without a size of its own, which Plotly.js fills with its default 700×450 plot. Passing `style` replaces it.
- A fixed `layout.width` or `layout.height` wins over the container on that axis.
- A plot that is not displayed (`display: none` on it or above it) is left alone, and resized when it is shown again.
- `useResize={false}` passes `layout` and `config` through untouched and observes nothing.

## 🎬 Animation

For data that changes over time, change the props: every change is one `Plotly.react`, and [`layout.transition`](https://plotly.com/javascript/reference/layout/#layout-transition) animates between them.

```tsx
const [phase, setPhase] = createSignal(0);
const x = Array.from({ length: 50 }, (_, i) => i * 0.1);

<Plot
  data={[{ type: "scatter", mode: "lines", x, y: x.map((value) => Math.sin(value + phase())) }]}
  layout={{ transition: { duration: 300, easing: "cubic-in-out" }, yaxis: { range: [-1, 1] } }}
/>;
```

For Plotly.js's own frame animations, pass `frames` and drive them through the element with [`Plotly.animate`](https://plotly.com/javascript/plotlyjs-function-reference/#plotlyanimate), or with [sliders and buttons](https://plotly.com/javascript/animations/) in the layout.

## 💻 TypeScript

The prop types are the types Plotly.js 4 ships, under shorter names:

| Type                                            | Is                                                      |
| ----------------------------------------------- | ------------------------------------------------------- |
| `PlotlyData`                                    | One trace (`Data`). The `data` prop is `PlotlyData[]`   |
| `PlotlyLayout`                                  | `Partial<Layout>`                                       |
| `PlotlyConfig`                                  | `Partial<Config>`                                       |
| `PlotlyFrame`                                   | One animation frame, with `data` typed as traces        |
| `PlotlyFigure`                                  | `{ data, layout, frames }`, as the callbacks receive it |
| `PlotComponentEventHandlers`                    | The event handler props                                 |
| `BeforePlotArguments`                           | What `onBeforePlot` receives: `[data, layout, config]`  |
| `PlotProps`                                     | Every prop of the component                             |
| `PlotlyModule`, `PlotlyLoader`, `PlotComponent` | What the factory takes and returns                      |

Everything else comes from Plotly.js itself:

```tsx
import type { PlotMouseEvent, PlotSelectionEvent } from "plotly.js-dist-min";
```

`@types/plotly.js` describes Plotly.js 3 and is not compatible with these types; remove it when you move to Plotly.js 4.

## 🔄 Migrating from 0.1.x to 1.0

1.0 is the Solid 2.0 and Plotly.js 4 release; 0.1.x is the last release for Solid 1 and Plotly.js 3. `createPlotComponent` and its props are unchanged.

**Requirements**

- `solid-js` and `@solidjs/web` `^2.0.0` are peer dependencies (was `solid-js >=1.6.0`): `npm install solid-js@^2 @solidjs/web@^2`.
- `plotly.js-dist-min ^4.1.0` is a peer dependency, for its types: `npm install plotly.js-dist-min@^4`. Remove `@types/plotly.js` and `@types/plotly.js-dist-min`.
- tsconfig: `"jsxImportSource": "@solidjs/web"`.
- Staying on Solid 1 or Plotly.js 3? Keep `@dschz/solid-plotly@^0.1`.

**Behavior changes**

- Errors: 0.1 dropped a Plotly.js error when there was no `onError`. 1.0 sends it to the nearest `<Errored>`; without one, Solid halts the app. Give every plot an `onError` or a boundary.
- `frames` reach Plotly.js. 0.1 accepted the prop and never passed it on. They are kept when the `config` changes, and removed when the prop goes back to `undefined`.
- `onPurge` is called before the plot is purged, with its figure. 0.1 called it afterwards, when the figure was already gone.
- The plot is no longer updated right after it is created. 0.1 called `Plotly.react` once at mount with the figure it had just drawn, so `onUpdate` fired once without a change.
- Event handlers that change after the first draw are followed; 0.1 attached the handlers it found at the first draw and kept them. Listeners are removed one by one, so a listener you attached yourself to the element is no longer removed with them.
- A plot that is not displayed is not resized. 0.1 asked Plotly.js to, which rejected with "Resize must be passed a displayed plot div element".
- With `useResize={false}`, the plot is no longer resized once after it is created.
- Unmounting before the first draw has finished purges the container; 0.1 left the plot behind.
- Prop changes reach the plot on the next microtask, as all writes do in Solid 2.0. In tests, call `flush()` after setting a signal before asserting on the plot.

**Types**

- The types are Plotly.js 4's own, imported from `plotly.js-dist-min` (was `@types/plotly.js`). Import event and trace types from `"plotly.js-dist-min"` instead of `"plotly.js"`.
- `onBeforePlot` is typed with what Plotly.js passes it, the array `[data, layout, config]` (was typed as a DOM `Event`). The handlers that can cancel (`onBeforePlot`, `onLegendClick`, `onLegendDoubleClick`, `onSunburstClick`) may return nothing.
- `PlotlyFigure.frames` is always an array, empty when the plot has no frames (was typed `PlotlyFrame[] | null`).
- `ref` is typed `JSX.Ref<HTMLDivElement>` (was a callback only): `ref={el}` with a variable and arrays of refs now type-check.
- `PlotlyModule` names the four functions the component calls and accepts any module that has them, whatever its types.
- `JSX` types come from `@solidjs/web` (was `solid-js`).

**New in 1.0**

- Async data: `data` accepts a pending async value. The plot's frame is drawn until it lands, and a refetch keeps the plot (see [Async Data](#-async-data)).
- `<Errored>` support: a rejected async prop, or an unhandled Plotly.js error, goes to the nearest boundary, and `reset()` retries.
- Plotly.js on demand: `createPlotComponent(() => import("plotly.js-dist-min"))` (see [Loading Plotly.js on demand](#loading-plotlyjs-on-demand)).
- Server rendering and hydration, with a `solid` export condition (the JSX-preserved source) for bundlers with Solid's compiler (see [Server-Side Rendering](#️-server-side-rendering)).

## 🎮 Live Demo

The **[live playground](https://dsnchz.github.io/solid-plotly/)** has a page for each feature. It's deployed from `main`, so it shows the latest code.

### Running the Playground Locally

```bash
git clone https://github.com/dsnchz/solid-plotly.git
cd solid-plotly

# Install dependencies
bun install

# Start the playground at http://localhost:3000
bun start

# Run the tests
bun run test

# Build the library
bun run build
```

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

Also check out the [Discord](https://discord.gg/XUVHnhsHKK) community.

## 📄 License

MIT © [Daniel Sanchez](https://github.com/dsnchz)
