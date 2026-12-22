/** The example pages, as the navbar and the home page list them. */
export const EXAMPLES = [
  {
    path: "/basic",
    name: "Basic Example",
    description: "Simple scatter and bar charts with basic configuration",
  },
  {
    path: "/factory",
    name: "Factory Pattern",
    description: "Using the factory pattern with a Plotly module or a lazy loader",
  },
  {
    path: "/interactive",
    name: "Interactive",
    description: "Real-time data updates and user interactions",
  },
  {
    path: "/responsive",
    name: "Responsive",
    description: "Responsive charts that adapt to container size",
  },
  {
    path: "/events",
    name: "Events",
    description: "Comprehensive event handling examples",
  },
  {
    path: "/animation",
    name: "Animation",
    description: "Animated transitions and frame-based animations",
  },
  {
    path: "/async",
    name: "Async Data",
    description: "Traces from an async memo, with refresh, loading and error states",
  },
] as const;
