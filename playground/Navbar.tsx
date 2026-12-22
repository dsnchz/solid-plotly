import { For } from "solid-js";

import { EXAMPLES } from "./examples";
import { withBase } from "./paths";

const LINKS = [{ path: "/", name: "Home" }, ...EXAMPLES] as const;

export const Navbar = () => {
  return (
    <nav class="bg-gray-800 text-white h-full flex flex-col">
      <div class="px-4 py-3 border-b border-gray-700">
        <div class="text-xl font-bold">Solid Plotly Playground</div>
        <div class="text-sm text-gray-300">Usage examples of the Plot component</div>
      </div>

      <div class="p-4 space-y-2 flex-1">
        <For each={LINKS}>
          {(link) => (
            // The router marks the link of the current page with aria-current="page".
            <a
              href={withBase(link.path)}
              class="block px-3 py-2 rounded-md text-gray-300 hover:bg-gray-700 hover:text-white transition-colors aria-[current=page]:bg-gray-700 aria-[current=page]:text-white"
            >
              {link.name}
            </a>
          )}
        </For>
      </div>

      <div class="p-4 border-t border-gray-700 mt-auto">
        <div class="text-xs text-gray-400">Built with SolidJS + Plotly.js</div>
      </div>
    </nav>
  );
};
