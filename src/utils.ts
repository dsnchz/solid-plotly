import type { PlotlyHTMLElement } from "plotly.js-dist-min";

import type { PlotComponentEventName, PlotlyEventName, PlotlyFigure, PlotlyFrame } from "./types";

/** `onLegendClick` → `plotly_legendclick`. */
export const convertComponentEventNameToPlotlyEventName = (eventName: PlotComponentEventName) => {
  const eventNameWithoutOnPrefix = eventName.substring(2); // remove the "on" prefix, as it's always present
  return `plotly_${eventNameWithoutOnPrefix.toLowerCase()}` as PlotlyEventName;
};

/** A drawn plot's element: Plotly keeps the frames on it, under a key its types leave out. */
type PlotlyHTMLElementWithTransitionData = PlotlyHTMLElement & {
  readonly _transitionData: {
    readonly _frames: PlotlyFrame[];
  };
};

export const getFigureData = (plotElement: PlotlyHTMLElement): PlotlyFigure => ({
  data: plotElement.data,
  layout: plotElement.layout,
  frames: (plotElement as PlotlyHTMLElementWithTransitionData)._transitionData._frames,
});
