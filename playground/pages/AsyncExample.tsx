import { createMemo, createSignal, Errored, isPending, Loading, untrack } from "solid-js";

import type { PlotlyData, PlotlyLayout } from "../../src";
import { Plot } from "../components/Plot";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const REGIONS = [
  { name: "North", color: "#2563eb" },
  { name: "South", color: "#16a34a" },
  { name: "West", color: "#dc2626" },
] as const;

const LAYOUT: PlotlyLayout = {
  title: { text: "Monthly Revenue by Region" },
  width: 800,
  height: 450,
  xaxis: { title: { text: "Month" }, type: "category", categoryarray: MONTHS },
  yaxis: { title: { text: "Revenue (K)" }, range: [0, 120] },
  showlegend: true,
};

const generateTraces = (): PlotlyData[] =>
  REGIONS.map((region) => ({
    x: MONTHS,
    y: MONTHS.map(() => Math.round(20 + Math.random() * 90)),
    type: "scatter",
    mode: "lines+markers",
    name: region.name,
    line: { color: region.color, width: 2 },
  }));

// Sample data, delivered after a delay like a network response, or a failed one.
const fetchTraces = (fail: boolean): Promise<PlotlyData[]> => {
  const { promise, resolve, reject } = Promise.withResolvers<PlotlyData[]>();
  setTimeout(() => {
    if (fail) reject(new Error("The revenue service is unavailable (simulated failure)."));
    else resolve(generateTraces());
  }, 800);
  return promise;
};

export const AsyncExample = () => {
  const [request, setRequest] = createSignal(0);
  const [failNext, setFailNext] = createSignal(false);

  // Async data, passed straight to the plot: its empty frame (title, axes) is drawn until the
  // first response, and keeps its traces while a refresh is on the way.
  const traces = createMemo(() => {
    request();
    // Read once per request: flipping the toggle does not refetch by itself.
    const fail = untrack(failNext);
    const response = fetchTraces(fail);
    // A one-off failure: the request after it (a retry) succeeds.
    return fail ? response.finally(() => setFailNext(false)) : response;
  });

  return (
    <div class="p-4">
      <h1 class="text-2xl font-bold mb-4">Async Data Example</h1>

      <p class="mb-4 text-gray-600">
        The traces come from an async memo passed straight to <code>data</code>. While the first
        response is on its way the plot draws its empty frame; a refresh keeps the current traces
        until the new ones land. A failed request goes to the nearest <code>&lt;Errored&gt;</code>,
        whose retry fetches again.
      </p>

      <label class="mb-4 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={failNext()}
          onChange={(e) => setFailNext(e.currentTarget.checked)}
        />
        Fail next request
      </label>

      <Errored
        fallback={(error, reset) => (
          <div class="max-w-[800px] p-6 bg-red-50 border border-red-200 rounded-lg space-y-3">
            <h3 class="text-lg font-semibold text-red-800">Could not load the data</h3>
            <p class="text-sm text-red-700">{(error() as Error).message}</p>
            <button
              onClick={() => reset()}
              class="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        )}
      >
        <div class="mb-4 flex items-center gap-4">
          {/* `isPending` reads the data, so before the first response it suspends like any other
            read: <Loading> covers the first load, `isPending` every refresh after it. */}
          <Loading
            fallback={
              <button disabled class="px-4 py-2 bg-blue-600 text-white rounded opacity-50">
                Loading...
              </button>
            }
          >
            <button
              onClick={() => setRequest((n) => n + 1)}
              disabled={isPending(() => traces())}
              class="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending(() => traces()) ? "Refreshing..." : "Refresh"}
            </button>
          </Loading>
          <span class="text-sm text-gray-600">
            Traces: <Loading fallback="…">{traces().length}</Loading>
          </span>
        </div>

        <div class="inline-block bg-white p-4 rounded-lg shadow">
          <Plot id="async-plot" data={traces()} layout={LAYOUT} />
        </div>
      </Errored>
    </div>
  );
};
