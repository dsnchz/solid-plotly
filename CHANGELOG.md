# @dschz/solid-plotly

## 1.0.2

### Patch Changes

- 1e020a6: The package ships an `llms.txt` agent cheatsheet on npm and JSR: a dense summary of the API, its conventions and the names that are not part of it.

## 1.0.1

### Patch Changes

- c346008: Packaging and documentation; the component is unchanged.

  - `package.json` declares `"sideEffects": false`, so a bundler can leave the package out where nothing of it is used.
  - README: a note on tests that use fake timers (a change after the first draw waits for the next animation frame, which fake timers hold back), and the tip on `layout.transition` is plain Markdown, which npm and JSR render too.

## 1.0.0

### Major Changes

- af5546a: Solid 2.0 and Plotly.js 4. This release requires `solid-js` ^2.0.0, `@solidjs/web` ^2.0.0 and `plotly.js-dist-min` ^4.2.0 (all peer dependencies); 0.1.x stays the line for Solid 1 and Plotly.js 3. The API is unchanged: `createPlotComponent`, with the same props and callbacks.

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

## 0.1.3

### Patch Changes

- Adds JSR score badge to readme

## 0.1.2

### Patch Changes

- Updates readme badges

## 0.1.1

### Patch Changes

- Adds missing return signature for jsr publish

## 0.1.0

### 🎉 Initial Release

Welcome to `@dschz/solid-plotly` - a modern, type-safe SolidJS wrapper for Plotly.js with fine-grained reactivity and comprehensive event support!

### ✨ Major Features

#### 🏭 **Factory Pattern Architecture**

- **Plotly-agnostic design** - Bring your own Plotly.js bundle for optimal bundle size
- **Flexible distribution support** - Works with `plotly.js-dist-min`, `plotly.js-basic-dist`, `plotly.js-dist`, or custom builds
- **Tree-shakable** - Only includes the Plotly.js features you actually use
- **Zero bundled dependencies** - No Plotly.js version lock-in

#### ⚡ **SolidJS Integration**

- **Fine-grained reactivity** - Leverages SolidJS's reactive primitives for optimal performance
- **Efficient updates** - Only re-renders when data actually changes
- **Automatic lifecycle management** - Handles component mounting, updating, and cleanup
- **Signal-friendly** - Works seamlessly with SolidJS signals and stores

#### 📱 **Responsive by Default**

- **Automatic resizing** - Built-in ResizeObserver integration for responsive charts
- **Container-aware** - Automatically adapts to parent container size changes
- **Performance optimized** - Efficient resize handling with proper cleanup
- **Configurable** - Can be disabled via `useResize={false}` prop

#### 🎯 **Complete TypeScript Support**

- **Full type safety** - Comprehensive TypeScript definitions for all Plotly.js types
- **Utility types** - Exported `PlotlyData`, `PlotlyLayout`, `PlotlyConfig`, and more
- **JSDoc documentation** - Detailed inline documentation for all props and methods
- **IntelliSense support** - Rich autocompletion and type checking in IDEs

### 🎪 **Event System**

#### **30+ Event Handlers**

Complete support for all official Plotly.js events:

**Mouse & Interaction Events:**

- `onClick`, `onDoubleClick`, `onHover`, `onUnhover`

**Selection Events:**

- `onSelected`, `onSelecting`, `onDeselect`

**Layout Events:**

- `onRelayout`, `onRelayouting`, `onRestyle`

**Legend Events:**

- `onLegendClick`, `onLegendDoubleClick`

**UI Element Events:**

- `onClickAnnotation`, `onSliderChange`, `onSliderStart`, `onSliderEnd`

**Plot Lifecycle Events:**

- `onAfterPlot`, `onBeforePlot`, `onRedraw`, `onAutoSize`

**Animation Events:**

- `onAnimated`, `onAnimatingFrame`, `onAnimationInterrupted`, `onTransitioning`, `onTransitionInterrupted`

**Export Events:**

- `onAfterExport`, `onBeforeExport`

**Framework Events:**

- `onFramework`, `onSunburstClick`, `onEvent`

#### **Lifecycle Callbacks**

- `onInitialized` - Fired when plot is first created
- `onUpdate` - Fired when plot data/layout updates
- `onPurge` - Fired when plot is destroyed
- `onResize` - Fired when plot is resized
- `onError` - Fired when errors occur during plot operations

### 🛠 **Component API**

#### **Core Props**

- `data: PlotlyData[]` - Array of data traces (required)
- `layout?: PlotlyLayout` - Layout configuration for axes, title, margins, etc.
- `config?: PlotlyConfig` - Plotly configuration options
- `frames?: PlotlyFrame[]` - Animation frames for animated plots

#### **Customization Props**

- `id?: string` - Container element ID (default: "solid-plotly")
- `class?: string` - CSS class names for styling
- `style?: JSX.CSSProperties` - Inline styles
- `ref?: (el: HTMLDivElement) => void` - Access to underlying DOM element

#### **Behavior Props**

- `useResize?: boolean` - Enable/disable automatic resizing (default: true)

### 🔧 **Developer Experience**

#### **Comprehensive Documentation**

- **Detailed README** - Complete API reference with examples
- **TypeScript examples** - Real-world usage patterns
- **Multiple chart types** - Examples for scatter, bar, line, pie, and more
- **Animation examples** - Frame-based and real-time data updates
- **Event handling examples** - Interactive chart implementations

#### **Example Patterns**

- **Reactive data updates** - Dynamic chart updates with SolidJS signals
- **Event handling** - Interactive charts with click, hover, and selection
- **Responsive layouts** - Auto-resizing charts that adapt to containers
- **Animation** - Smooth transitions and real-time data streaming
- **Error handling** - Robust error management and recovery

### ✅ **Quality Assurance**

#### **Comprehensive Testing**

- **28 test cases** across 2 test files
- **100% code coverage** - Statements, branches, functions, and lines
- **Integration tests** - End-to-end component behavior testing
- **Unit tests** - Individual utility function testing
- **Mock-based testing** - Isolated component testing without Plotly.js dependency

#### **Test Coverage Areas**

- Component lifecycle (mount, update, unmount)
- Event attachment and removal
- Reactive data updates
- Error handling and recovery
- Resize observer integration
- Figure data extraction
- Edge cases and error conditions

#### **Code Quality**

- **TypeScript strict mode** - Maximum type safety
- **ESLint configuration** - Consistent code style and best practices
- **Prettier formatting** - Automated code formatting
- **Build validation** - Successful compilation and bundling

### 🎛 **Supported Plotly.js Distributions**

#### **Recommended for Web Apps**

- `plotly.js-dist-min` (~4.3MB minified, ~1.3MB minified+gzipped) - Most chart types with full features

#### **Other Supported Distributions**

- `plotly.js-basic-dist` (~2.7MB unpacked, ~333KB minified+gzipped) - Basic chart types (bar, pie, scatter)
- `plotly.js-dist` (~10.8MB unpacked, ~1.3MB minified+gzipped) - All chart types and features
- `plotly.js` - Custom builds with cherry-picked modules

### 📦 **Package Information**

#### **Bundle Characteristics**

- **Zero runtime dependencies** - Only peer dependency on solid-js
- **Small bundle size** - Core library is lightweight and tree-shakable
- **ESM and CJS support** - Works in modern and legacy environments
- **TypeScript declarations** - Complete .d.ts files for type checking

#### **Peer Dependencies**

- `solid-js >= 1.6.0` - Compatible with all modern SolidJS versions

#### **Runtime Dependencies**

- `@dschz/try-catch ^1.1.2` - Utility for safe async operations

### 🚀 **Getting Started**

```bash
# Install the library
npm install @dschz/solid-plotly

# Choose your Plotly.js distribution
npm install plotly.js-dist-min  # Recommended for most web apps
```

```tsx
import Plotly from "plotly.js-dist-min";
import { createPlotComponent } from "@dschz/solid-plotly";

// Create your Plot component
const Plot = createPlotComponent(Plotly);

// Use in your app
function MyChart() {
  return (
    <Plot
      data={[{ x: [1, 2, 3], y: [1, 4, 2], type: "scatter" }]}
      layout={{ title: "My First Chart" }}
      onClick={(event) => console.log("Clicked:", event.points)}
    />
  );
}
```

### 📋 **Migration Notes**

This is the initial release, so no migration is needed. Future releases will include migration guides as needed.

### 🙏 **Acknowledgments**

Special thanks to:

- The [SolidJS](https://solidjs.com) team for the amazing reactive framework
- The [Plotly.js](https://plotly.com/javascript/) team for the powerful charting library
- The React Plotly.js community for inspiration on API design

---

**Full Changelog**: https://github.com/dsnchz/solid-plotly/commits/v0.1.0
