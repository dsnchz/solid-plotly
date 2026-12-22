---
"@dschz/solid-plotly": major
---

Solid 2.0 and Plotly.js 4. This release requires `solid-js` ^2.0.0, `@solidjs/web` ^2.0.0 and `plotly.js-dist-min` ^4.2.0 (all peer dependencies); 0.1.x stays the line for Solid 1 and Plotly.js 3. The API is unchanged: `createPlotComponent`, with the same props and callbacks.

- Async data works: `data` can come from an async memo. While it first loads, the plot's frame is drawn without traces; they are added when they land, and the plot keeps its traces during a refetch. A pending `layout`, `config` or `frames` delays drawing the plot.
- A plot never suspends a `<Loading>` around it; to show a boundary's fallback instead of the plot, read the value outside the plot (`<Show when={data()}>`).
- A rejected async prop goes to the nearest `<Errored>` boundary. So does a Plotly.js error when there is no `onError` prop (0.1 dropped it silently). The plot is kept while the fallback is shown, and `reset()` retries.
- Plotly.js can be loaded on demand: `createPlotComponent(() => import("plotly.js-dist-min"))`. It is requested when the first plot draws, once per factory, and never on the server.
- Server rendering and hydration: the server renders the container, and the plot is drawn in it after hydration. Data the server streamed are used as they are, with no empty frame first.
- The types are the ones Plotly.js 4 ships, imported from `plotly.js-dist-min`, the new peer dependency (4.2.0 is the first release whose types cover every event). `@types/plotly.js` is no longer used. `onBeforePlot` is typed with what Plotly.js passes it, the array `[data, layout, config]` (new type `BeforePlotArguments`), the handlers that can cancel may return nothing, and `PlotlyFigure.frames` is always an array.
- Every Plotly.js event has a handler prop: `onAnimating`, `onBeforeHover`, `onButtonClicked`, `onExportFail`, `onIcicleClick`, `onLegendTitleClick`, `onLegendTitleDoubleClick`, `onReact`, `onTransitioned`, `onTreemapClick` and `onWebGlContextLost` are new.
- `onUpdate` also runs when Plotly.js changes the figure itself (a zoom, a pan, a legend click, an updatemenu button, an animation), so the figure can be kept in state.
- Less drawing. A figure the plot already shows is not handed to Plotly.js again: `layout` and `config` are compared by what they say, so a new object with the same content costs nothing, and no longer resets the user's zoom. A change of nothing but axis ranges is applied with `Plotly.relayout`, which redraws those axes only. There is one draw per animation frame at most, and none while the plot is not displayed; the latest props are drawn afterwards.
- Plotly.js draws a copy of the `layout`: the object you pass is no longer written to.
- Resizing is left to Plotly.js, which observes a responsive plot itself from 4.2; the component's own `ResizeObserver` is gone. `onResize` is called after Plotly.js has resized the plot, and a resize is no longer an `onError` matter. The factory's module needs `relayout` instead of `Plots.resize`.
- `frames` are passed to Plotly.js. 0.1 accepted the prop and ignored it. They are kept when the `config` changes and removed when the prop is.
- `onPurge` is called before the plot is purged, with its figure (0.1 called it afterwards, with an empty one).
- The plot is no longer updated a second time right after it is created; it is updated only when a prop changes, and changes made while Plotly.js is drawing are drawn afterwards, the latest only.
- Event handlers that change after the first draw are followed, and listeners are removed one by one instead of with `removeAllListeners`.
- A plot that is not displayed is not resized (0.1 got an unhandled rejection from Plotly.js), and unmounting before the first draw has finished purges the container.
- The `ref` prop takes any Solid ref: a variable (`ref={el}`), a callback, or an array of them (it was typed as a callback only).
- `PlotlyModule` names the functions the component calls instead of picking them from `@types/plotly.js`, so it accepts a module whatever its types are.
- Package: a `solid` export condition ships a JSX-preserved build, so Solid-aware bundlers (SolidStart, `@solidjs/vite-plugin`) compile it for their own target. JSR now publishes the compiled build instead of `.tsx` source, which JSR does not compile.
