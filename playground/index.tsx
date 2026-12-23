import "./index.css";

import { render } from "@solidjs/web";

import { App } from "./App";

// Solid's diagnostics, for Playwright to read (`captureBrowserArtifact`). Imported dynamically so
// that the production build leaves them out.
if (import.meta.env.DEV) {
  const { installDiagnosticsBridge } = await import("@solidjs/diagnostics/browser");
  installDiagnosticsBridge();
}

const root = document.getElementById("root");

if (import.meta.env.DEV && !(root instanceof HTMLElement)) {
  throw new Error(
    "Root element not found. Did you forget to add it to your index.html? Or maybe the id attribute got misspelled?",
  );
}

render(() => <App />, root!);
