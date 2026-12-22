import { existsSync, readFileSync } from "node:fs";

import { waitFor } from "@solidjs/testing-library";
import { hydrate } from "@solidjs/web";
import { flush } from "solid-js";
import { afterEach, describe, expect, test, vi } from "vitest";

import { artifactPath } from "./artifacts";
import { scenarios } from "./scenarios";

/**
 * Client half of the hydration lane (vite.config.hydration.ts): hydrates the markup
 * render.hydration.server.test.tsx wrote, with the hydratable client build of the same source
 * and the real Plotly.js, loaded on demand.
 *
 * 1. Hydration neither warns nor errors (the dev runtime warns on a claim mismatch).
 * 2. The server's elements are claimed, not re-created; the only new DOM is the plots, inside
 *    the server's plot containers.
 * 3. Each plot is drawn in its server-rendered container.
 * 4. Data still pending after hydration: the plot's frame is drawn without traces, and the
 *    traces are added to that plot when they land.
 * 5. Data the server streamed are adopted: the plot is first drawn with its traces, although
 *    the client's own request for them never answers.
 * 6. The hydrated plot is live: a signal changes its title.
 */

const loadArtifact = (name: string): string => {
  const file = artifactPath(name);
  if (!existsSync(file)) {
    throw new Error(`Missing server markup for "${name}": run bun run test:hydration.`);
  }
  return readFileSync(file, "utf-8");
};

const allNodes = (root: Node): Node[] => {
  const out: Node[] = [];
  const walk = (node: Node) => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      out.push(child);
      walk(child);
    }
  };
  walk(root);
  return out;
};

const traces = (container: HTMLElement) => container.querySelectorAll(".scatterlayer .trace");

describe("hydration lane: client hydrate", () => {
  let dispose: (() => void) | undefined;
  let host: HTMLDivElement | undefined;
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    host?.remove();
    vi.restoreAllMocks();
  });

  for (const make of scenarios) {
    const scenario = make();
    test(scenario.name, async () => {
      // Plotly probes for a canvas context, which jsdom reports as not implemented, on the
      // console. Answer as a browser without one does.
      vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);

      const current = document.createElement("div");
      host = current;
      document.body.appendChild(current);
      // The bootstrap the hydration script installs in a real page.
      Reflect.set(globalThis, "_$HY", { events: [], completed: new WeakSet(), r: {}, fe() {} });
      current.innerHTML = loadArtifact(scenario.name);
      // A browser runs the server's inline scripts (they tell the client which <Loading>
      // boundaries rendered a fallback); scripts inserted with innerHTML never run, so run them.
      for (const script of current.querySelectorAll("script")) {
        new Function(script.textContent ?? "")();
      }

      const serverNodes = new Set(allNodes(current));
      const containers = [...current.querySelectorAll<HTMLElement>(".plot")];
      expect(containers).toHaveLength(scenario.plotCount);

      const warn = vi.spyOn(console, "warn");
      const error = vi.spyOn(console, "error");
      try {
        dispose = hydrate(() => <scenario.App />, current);
        flush();

        await waitFor(() => expect(scenario.plots).toHaveLength(scenario.plotCount));

        // (3) each plot is its server-rendered container, in document order
        expect(scenario.plots).toEqual(containers);
        for (const container of containers) {
          expect(container.querySelector("svg.main-svg")).toBeInTheDocument();
        }

        // (4) the frame without traces, then the traces, in the same plot
        // (5) a streamed scenario has its traces from the first draw
        expect(scenario.firstTraces[0]).toBe(scenario.pendingData ? 0 : 1);
        if (scenario.pendingData) {
          expect(traces(containers[0]!)).toHaveLength(0);
          scenario.afterHydrate?.();
        }
        await waitFor(() => expect(traces(containers[0]!)).toHaveLength(1));

        // (2) claimed: the server's containers and the content around them are the live elements
        expect([...current.querySelectorAll(".plot")]).toEqual(containers);
        for (const text of scenario.serverText) expect(current.textContent).toContain(text);
        const created = allNodes(current).filter(
          (node) =>
            !serverNodes.has(node) &&
            !(node.nodeType === 3 && node.nodeValue === "") &&
            !containers.some((container) => container.contains(node)),
        );
        expect(created.map((node) => node.nodeName)).toEqual([]);

        // (6) live
        scenario.retitle("Hydrated");
        flush();
        await waitFor(() =>
          expect(containers[0]!.querySelector(".gtitle")).toHaveTextContent("Hydrated"),
        );
        expect(scenario.plots).toHaveLength(scenario.plotCount);

        // (1)
        expect(warn.mock.calls.map((args) => String(args[0]))).toEqual([]);
        expect(error.mock.calls.map((args) => String(args[0]))).toEqual([]);
      } finally {
        warn.mockRestore();
        error.mockRestore();
      }
    });
  }
});
