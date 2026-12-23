import Plotly from "plotly.js-dist-min";
import { createSignal } from "solid-js";

import { createPlotComponent, type PlotlyModule } from "../../src";

type Call = "newPlot" | "react" | "relayout";

const [calls, setCalls] = createSignal<Readonly<Record<Call, number>>>({
  newPlot: 0,
  react: 0,
  relayout: 0,
});

/** How often the page's plots have called into Plotly.js, by function. */
export { calls };

/** Plotly's own function, counted on its way through. */
const counted =
  (name: Call) =>
  (root: HTMLElement, ...figure: never[]) => {
    setCalls((previous) => ({ ...previous, [name]: previous[name] + 1 }));
    return (Plotly[name] as (root: HTMLElement, ...figure: never[]) => Promise<unknown>)(
      root,
      ...figure,
    );
  };

const COUNTED: PlotlyModule = {
  newPlot: counted("newPlot"),
  react: counted("react"),
  relayout: counted("relayout"),
  purge: Plotly.purge,
};

/** The page's Plot component: Plotly.js as usual, counted to show how little it is asked to do. */
export const Plot = createPlotComponent(COUNTED);
