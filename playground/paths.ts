/**
 * An app path under the deployed base: "/solid-plotly/basic" on GitHub Pages, "/basic" in dev.
 * The router never adds its base to an href that starts with "/", so every in-app link needs this.
 */
export const withBase = (path: string) => import.meta.env.BASE_URL + path.slice(1);
