import type {
  ButtonClickedEvent,
  ClickAnnotationEvent,
  Config,
  Data,
  FrameAnimationEvent,
  IcicleClickEvent,
  Layout,
  LegendClickEvent,
  LegendTitleClickEvent,
  PlotHoverEvent,
  PlotlyDataLayoutConfig,
  PlotlyHTMLElement,
  PlotMouseEvent,
  PlotReactEvent,
  PlotRelayoutEvent,
  PlotRestyleEvent,
  PlotSelectionEvent,
  SliderChangeEvent,
  SliderEndEvent,
  SliderStartEvent,
  SunburstClickEvent,
  TreemapClickEvent,
  WebGLContextLostEvent,
} from "plotly.js-dist-min";

import { PLOT_COMPONENT_EVENT_NAMES, PLOTLY_EVENT_NAMES } from "./constants";

/**
 * Plotly configuration object type.
 *
 * Defines options for plot behavior, appearance, and interaction settings.
 * This is a partial type of Plotly.js's `Config`, allowing any subset of configuration options.
 *
 * @example
 * ```tsx
 * const config: PlotlyConfig = {
 *   displayModeBar: true,
 *   responsive: true,
 *   toImageButtonOptions: {
 *     format: 'png',
 *     filename: 'custom_image'
 *   }
 * };
 * ```
 */
export type PlotlyConfig = Partial<Config>;

/**
 * Single data trace type for Plotly charts.
 *
 * Represents one data series/trace that can be plotted. Multiple PlotlyData objects
 * make up the data array passed to a chart.
 *
 * @example
 * ```tsx
 * const trace: PlotlyData = {
 *   x: [1, 2, 3, 4],
 *   y: [10, 11, 12, 13],
 *   type: 'scatter',
 *   mode: 'lines+markers',
 *   name: 'Sample Data'
 * };
 * ```
 */
export type PlotlyData = Data;

/**
 * Animation frame type for animated Plotly charts.
 *
 * Used to define individual frames in animated visualizations, allowing for
 * smooth transitions between different states of data.
 *
 * @example
 * ```tsx
 * const frame: PlotlyFrame = {
 *   name: 'frame1',
 *   data: [{ x: [1, 2], y: [1, 4] }],
 *   layout: { title: 'Frame 1' }
 * };
 * ```
 */
export type PlotlyFrame = Omit<
  NonNullable<PlotlyDataLayoutConfig["frames"]>[number],
  "data" | "traces"
> & {
  /** The traces this frame changes, in the format of the `data` prop */
  data?: PlotlyData[];
  /** The indices, in the `data` prop, of the traces this frame changes */
  traces?: number[];
};

/**
 * Plotly layout configuration type.
 *
 * Defines the overall appearance and structure of the plot including axes,
 * titles, margins, colors, and other visual elements. This is a partial type
 * allowing any subset of layout options.
 *
 * @example
 * ```tsx
 * const layout: PlotlyLayout = {
 *   title: 'My Chart Title',
 *   xaxis: { title: 'X Axis' },
 *   yaxis: { title: 'Y Axis' },
 *   margin: { t: 50, l: 50, r: 50, b: 50 }
 * };
 * ```
 */
export type PlotlyLayout = Partial<Layout>;

export type PlotComponentEventName = (typeof PLOT_COMPONENT_EVENT_NAMES)[number];
export type PlotlyEventName = (typeof PLOTLY_EVENT_NAMES)[number];

export type VoidHandler = () => void;

/**
 * What Plotly.js hands a `plotly_beforeplot` listener: the data, layout and config of the draw
 * that is about to run, in one array. Each is `null` or `undefined` when the draw was not given
 * one, as when Plotly.js redraws the plot on its own. (Plotly.js's `BeforePlotEvent` type
 * describes an object with these three as keys; the array is what it passes.)
 */
export type BeforePlotArguments = readonly [
  data?: PlotlyData[] | null,
  layout?: PlotlyLayout | null,
  config?: PlotlyConfig | null,
];

/**
 * What a handler that can cancel returns: `false` cancels what Plotly.js would do next; anything
 * else, or nothing, lets it go ahead.
 */
// eslint-disable-next-line @typescript-eslint/no-invalid-void-type -- as Plotly.js types it: such a handler may return nothing
export type Cancelable = boolean | void;

/**
 * Complete interface for all Plotly event handlers supported by the component.
 *
 * Provides type-safe event handling for all Plotly.js events including mouse interactions,
 * selections, layout changes, UI element interactions, and plot lifecycle events.
 * All event handlers are optional. The one Plotly.js event without a handler of its own is
 * `plotly_update`: the `onUpdate` prop reports it.
 *
 * @example
 * ```tsx
 * const eventHandlers: Partial<PlotComponentEventHandlers> = {
 *   onClick: (event) => console.log('Point clicked:', event.points[0]),
 *   onHover: (event) => console.log('Hovering over:', event.points[0]),
 *   onRelayout: (event) => console.log('Layout changed:', event),
 *   onSelected: (event) => console.log('Points selected:', event.points)
 * };
 * ```
 *
 * @remarks
 * Event handlers are organized into several categories:
 * - **Mouse Events**: onClick, onDoubleClick, onHover, onUnhover, onBeforeHover
 * - **Selection Events**: onSelected, onSelecting, onDeselect
 * - **Layout Events**: onRelayout, onRelayouting, onRestyle, onReact
 * - **Legend Events**: onLegendClick, onLegendDoubleClick, onLegendTitleClick, onLegendTitleDoubleClick
 * - **UI Events**: onClickAnnotation, onButtonClicked, onSliderChange, onSliderStart, onSliderEnd
 * - **Drill-down Events**: onSunburstClick, onTreemapClick, onIcicleClick
 * - **Lifecycle Events**: onAfterPlot, onBeforePlot, onRedraw, onAutoSize, onWebGlContextLost
 * - **Animation Events**: onAnimated, onAnimating, onAnimatingFrame, onTransitioning, onTransitioned
 */
export type PlotComponentEventHandlers = {
  /** Fired when an animation frame is being processed */
  onAnimatingFrame?: (event: FrameAnimationEvent) => void;
  /** Fired before a hover is shown, with the mouse event - return false to cancel the hover */
  onBeforeHover?: (event: MouseEvent) => Cancelable;
  /** Fired when a button of an updatemenu is clicked */
  onButtonClicked?: (event: ButtonClickedEvent) => void;
  /** Fired when an icicle chart sector is clicked - return false to prevent the default zoom */
  onIcicleClick?: (event: IcicleClickEvent) => Cancelable;
  /** Fired when a legend title is clicked - return false to prevent default behavior */
  onLegendTitleClick?: (event: LegendTitleClickEvent) => Cancelable;
  /** Fired when a legend title is double-clicked - return false to prevent default behavior */
  onLegendTitleDoubleClick?: (event: LegendTitleClickEvent) => Cancelable;
  /** Fired after `Plotly.react`, which is how the component applies every prop change */
  onReact?: (event: PlotReactEvent) => void;
  /** Fired when a treemap sector is clicked - return false to prevent the default zoom */
  onTreemapClick?: (event: TreemapClickEvent) => Cancelable;
  /** Fired when a WebGL plot loses its context */
  onWebGlContextLost?: (event: WebGLContextLostEvent) => void;
  /** Fired before plot rendering begins - return false to cancel */
  onBeforePlot?: (args: BeforePlotArguments) => Cancelable;
  /** Fired when a data point is clicked */
  onClick?: (event: PlotMouseEvent) => void;
  /** Fired when an annotation is clicked */
  onClickAnnotation?: (event: ClickAnnotationEvent) => void;
  /** Fired when hovering over a data point */
  onHover?: (event: PlotHoverEvent) => void;
  /** Fired when a legend item is clicked - return false to prevent default behavior */
  onLegendClick?: (event: LegendClickEvent) => Cancelable;
  /** Fired when a legend item is double-clicked - return false to prevent default behavior */
  onLegendDoubleClick?: (event: LegendClickEvent) => Cancelable;
  /** Fired when the plot layout is changed (zoom, pan, resize) */
  onRelayout?: (event: PlotRelayoutEvent) => void;
  /** Fired continuously while the layout is being changed */
  onRelayouting?: (event: PlotRelayoutEvent) => void;
  /** Fired when plot styling properties are changed */
  onRestyle?: (data: PlotRestyleEvent) => void;
  /** Fired when data points are selected */
  onSelected?: (event: PlotSelectionEvent) => void;
  /** Fired continuously while selecting data points */
  onSelecting?: (event: PlotSelectionEvent) => void;
  /** Fired when a slider value is changed */
  onSliderChange?: (event: SliderChangeEvent) => void;
  /** Fired when slider interaction ends */
  onSliderEnd?: (event: SliderEndEvent) => void;
  /** Fired when slider interaction starts */
  onSliderStart?: (event: SliderStartEvent) => void;
  /** Fired when a sunburst chart segment is clicked - return false to prevent the default zoom */
  onSunburstClick?: (event: SunburstClickEvent) => Cancelable;
  /** Fired when mouse leaves a data point */
  onUnhover?: (event: PlotMouseEvent) => void;

  /** Fired after export operation completes */
  onAfterExport?: VoidHandler;
  /** Fired after plot rendering completes */
  onAfterPlot?: VoidHandler;
  /** Fired after animation completes */
  onAnimated?: VoidHandler;
  /** Fired when an animation starts */
  onAnimating?: VoidHandler;
  /** Fired when animation is interrupted */
  onAnimationInterrupted?: VoidHandler;
  /** Fired when plot auto-resizes */
  onAutoSize?: VoidHandler;
  /** Fired before export operation begins */
  onBeforeExport?: VoidHandler;
  /** Fired when selection is cleared */
  onDeselect?: VoidHandler;
  /** Fired when plot is double-clicked */
  onDoubleClick?: VoidHandler;
  /** Fired when an export fails */
  onExportFail?: VoidHandler;
  /** Fired for framework-specific events */
  onFramework?: VoidHandler;
  /** Fired when plot is redrawn */
  onRedraw?: VoidHandler;
  /** Fired when a transition has completed */
  onTransitioned?: VoidHandler;
  /** Fired during plot transitions */
  onTransitioning?: VoidHandler;
  /** Fired when transition is interrupted */
  onTransitionInterrupted?: VoidHandler;

  /** Generic event handler for any plot event */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onEvent?: (data: any) => void;
};

/**
 * Complete plot figure data structure containing all plot information.
 *
 * Represents the full state of a Plotly chart including data traces, layout configuration,
 * and animation frames. This type is used in lifecycle callbacks to provide access
 * to the complete plot state.
 *
 * @example
 * ```tsx
 * const onInitialized = (figure: PlotlyFigure, element: PlotlyHTMLElement) => {
 *   console.log('Plot initialized with', figure.data.length, 'traces');
 *   console.log('Title:', figure.layout.title);
 *   console.log('Animation frames:', figure.frames.length);
 * };
 * ```
 */
export type PlotlyFigure = {
  /** Array of data traces in the plot */
  readonly data: Data[];
  /** Layout configuration of the plot */
  readonly layout: Partial<Layout>;
  /** Animation frames; empty when the plot has none */
  readonly frames: PlotlyFrame[];
};

export type UpdateFigureCallback = (figure: PlotlyFigure, el: PlotlyHTMLElement) => void;
