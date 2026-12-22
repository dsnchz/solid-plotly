import { createEffect, createSignal } from "solid-js";

import type { PlotlyData, PlotlyLayout } from "../../src";
import { Plot } from "../components/Plot";

const FRAME_COUNT = 60;

const LAYOUT: PlotlyLayout = {
  width: 800,
  height: 500,
  title: { text: "Animation Example - Sine Wave" },
  xaxis: {
    title: { text: "X" },
    range: [0, 5],
  },
  yaxis: {
    title: { text: "Y" },
    range: [-1, 1],
  },
  transition: {
    duration: 300,
    easing: "cubic-in-out",
  },
};

// The wave at one frame of the animation.
const waveAt = (frameIndex: number): PlotlyData => {
  const t = frameIndex * 0.1;
  const x = Array.from({ length: 50 }, (_, i) => i * 0.1);
  const y = x.map((val) => Math.sin(val + t) * Math.exp(-val * 0.1));
  return {
    x,
    y,
    type: "scatter",
    mode: "lines",
    line: { color: "blue", width: 3 },
    name: "Animated Wave",
  };
};

export const AnimationExample = () => {
  const [isAnimating, setIsAnimating] = createSignal(false);
  const [currentFrame, setCurrentFrame] = createSignal(0);
  const [animationSpeed, setAnimationSpeed] = createSignal(500);

  // Steps through the frames while the animation runs.
  createEffect(
    () => (isAnimating() ? animationSpeed() : undefined),
    (speed) => {
      if (speed === undefined) return;
      const interval = setInterval(
        () => setCurrentFrame((frame) => (frame + 1) % FRAME_COUNT),
        speed,
      );
      return () => clearInterval(interval);
    },
  );

  const resetAnimation = () => {
    setIsAnimating(false);
    setCurrentFrame(0);
  };

  return (
    <div class="p-4">
      <h1 class="text-2xl font-bold mb-4">Animation Example</h1>

      <div class="mb-6 space-y-4">
        <p class="text-gray-600">
          This example demonstrates animated charts using frame-based animations. The sine wave
          moves continuously when animation is enabled.
        </p>

        <div class="flex flex-wrap gap-4 items-center">
          <button
            onClick={() => setIsAnimating(true)}
            disabled={isAnimating()}
            class="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white rounded"
          >
            Start Animation
          </button>

          <button
            onClick={() => setIsAnimating(false)}
            disabled={!isAnimating()}
            class="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white rounded"
          >
            Stop Animation
          </button>

          <button
            onClick={resetAnimation}
            class="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded"
          >
            Reset
          </button>

          <label class="flex items-center gap-2">
            Speed (ms):
            <input
              type="range"
              min="100"
              max="1000"
              step="50"
              value={animationSpeed()}
              onInput={(e) => setAnimationSpeed(parseInt(e.currentTarget.value))}
              class="w-32"
            />
            <span class="w-12 text-center">{animationSpeed()}</span>
          </label>

          <div class="text-sm text-gray-600">
            Frame: {currentFrame() + 1} / {FRAME_COUNT}
          </div>
        </div>
      </div>

      <Plot
        data={[waveAt(currentFrame())]}
        layout={LAYOUT}
        config={{
          displayModeBar: true,
          showTips: false,
        }}
      />

      <div class="mt-4 p-4 bg-yellow-50 rounded">
        <h3 class="font-semibold mb-2">Animation Features:</h3>
        <ul class="list-disc list-inside space-y-1 text-sm">
          <li>Frame-based animation stepping through {FRAME_COUNT} frames of the wave</li>
          <li>Smooth transitions between data states (layout.transition)</li>
          <li>Configurable animation speed</li>
          <li>Start/stop/reset controls</li>
          <li>Real-time frame counter</li>
        </ul>
      </div>
    </div>
  );
};
