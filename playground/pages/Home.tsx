import { For } from "solid-js";

import { EXAMPLES } from "../examples";
import { withBase } from "../paths";

export const Home = () => {
  return (
    <div class="p-8">
      <h1 class="text-4xl font-bold mb-6">Welcome to Solid Plotly Playground</h1>
      <p class="text-lg text-gray-600 mb-8">
        This playground demonstrates various features and usage patterns of the Solid Plotly
        component. Navigate through the examples using the sidebar or the cards below.
      </p>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <For each={EXAMPLES}>
          {(example) => (
            <div class="border rounded-lg p-6 bg-white hover:shadow-lg transition-shadow">
              <h3 class="text-xl font-semibold mb-2">{example.name}</h3>
              <p class="text-gray-600 mb-4">{example.description}</p>
              <a
                href={withBase(example.path)}
                class="inline-block px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
              >
                View Example
              </a>
            </div>
          )}
        </For>
      </div>
    </div>
  );
};
