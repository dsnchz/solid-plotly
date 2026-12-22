import type { PlotHoverEvent, PlotMouseEvent } from "plotly.js-dist-min";
import { createEffect, createMemo, createSignal } from "solid-js";

import type { PlotlyData, PlotlyLayout } from "../../src";
import { Plot } from "../components/Plot";

const LAYOUT: PlotlyLayout = {
  width: 800,
  height: 500,
  title: { text: "Interactive Real-time Data" },
  xaxis: { title: { text: "Time" } },
  yaxis: { title: { text: "Value" } },
};

export const InteractiveExample = () => {
  const [dataPoints, setDataPoints] = createSignal(10);
  const [animationSpeed, setAnimationSpeed] = createSignal(1000);
  const [isAnimating, setIsAnimating] = createSignal(false);
  // Bumped to draw a new set of random values.
  const [generation, setGeneration] = createSignal(0);
  const [clickedPoint, setClickedPoint] = createSignal("");
  const [hoveredPoint, setHoveredPoint] = createSignal("");

  const data = createMemo((): PlotlyData[] => {
    generation();
    const count = dataPoints();
    return [
      {
        x: Array.from({ length: count }, (_, i) => i),
        y: Array.from({ length: count }, () => Math.random() * 100),
        type: "scatter",
        mode: "lines+markers",
        marker: { color: "blue", size: 8 },
        line: { color: "blue" },
        name: "Random Data",
      },
    ];
  });

  // New data on every tick while the animation runs.
  createEffect(
    () => (isAnimating() ? animationSpeed() : undefined),
    (speed) => {
      if (speed === undefined) return;
      const interval = setInterval(() => setGeneration((n) => n + 1), speed);
      return () => clearInterval(interval);
    },
  );

  const handleClick = (event: PlotMouseEvent) => {
    const point = event.points[0];
    if (point && typeof point.y === "number") {
      setClickedPoint(`Clicked: (${point.x}, ${point.y.toFixed(2)})`);
    }
  };

  const handleHover = (event: PlotHoverEvent) => {
    const point = event.points[0];
    if (point && typeof point.y === "number") {
      setHoveredPoint(`Hovering: (${point.x}, ${point.y.toFixed(2)})`);
    }
  };

  return (
    <div class="p-4">
      <h1 class="text-2xl font-bold mb-4">Interactive Example</h1>

      <div class="mb-6 space-y-4">
        <div class="flex flex-wrap gap-4 items-center">
          <label class="flex items-center gap-2">
            Data Points:
            <input
              type="range"
              min="5"
              max="50"
              value={dataPoints()}
              onInput={(e) => setDataPoints(parseInt(e.currentTarget.value))}
              class="w-32"
            />
            <span class="w-8 text-center">{dataPoints()}</span>
          </label>

          <label class="flex items-center gap-2">
            Animation Speed (ms):
            <input
              type="range"
              min="100"
              max="2000"
              step="100"
              value={animationSpeed()}
              onInput={(e) => setAnimationSpeed(parseInt(e.currentTarget.value))}
              class="w-32"
            />
            <span class="w-12 text-center">{animationSpeed()}</span>
          </label>

          <button
            onClick={() => setIsAnimating((animating) => !animating)}
            class={[
              "px-4 py-2 rounded text-white",
              isAnimating() ? "bg-red-600 hover:bg-red-700" : "bg-green-600 hover:bg-green-700",
            ]}
          >
            {isAnimating() ? "Stop" : "Start"} Animation
          </button>

          <button
            onClick={() => setGeneration((n) => n + 1)}
            class="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded"
          >
            Generate New Data
          </button>
        </div>

        <div class="flex gap-4 text-sm">
          <div class="p-2 bg-blue-100 rounded">
            {clickedPoint() || "Click on a point to see coordinates"}
          </div>
          <div class="p-2 bg-green-100 rounded">
            {hoveredPoint() || "Hover over a point to see coordinates"}
          </div>
        </div>
      </div>

      <Plot
        data={data()}
        layout={LAYOUT}
        onClick={handleClick}
        onHover={handleHover}
        onUnhover={() => setHoveredPoint("")}
        config={{ displayModeBar: true }}
      />
    </div>
  );
};
