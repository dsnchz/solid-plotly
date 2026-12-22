import { createRouter } from "@solidjs/router";
import type { JSX } from "@solidjs/web";
import { Errored, type ParentProps } from "solid-js";

import { Navbar } from "./Navbar";
import { AnimationExample } from "./pages/AnimationExample";
import { AsyncExample } from "./pages/AsyncExample";
import { BasicExample } from "./pages/BasicExample";
import { ErrorPage } from "./pages/Error";
import { EventsExample } from "./pages/EventsExample";
import { FactoryExample } from "./pages/FactoryExample";
import { Home } from "./pages/Home";
import { InteractiveExample } from "./pages/InteractiveExample";
import { NotFound } from "./pages/NotFound";
import { ResponsiveExample } from "./pages/ResponsiveExample";

type Page = {
  readonly path: string;
  readonly component: () => JSX.Element;
};

const PAGES: readonly Page[] = [
  { path: "/", component: Home },
  { path: "/basic", component: BasicExample },
  { path: "/factory", component: FactoryExample },
  { path: "/interactive", component: InteractiveExample },
  { path: "/responsive", component: ResponsiveExample },
  { path: "/events", component: EventsExample },
  { path: "/animation", component: AnimationExample },
  { path: "/async", component: AsyncExample },
  { path: "*404", component: NotFound },
];

const Router = createRouter({
  // "/solid-plotly" on GitHub Pages, "" in dev
  base: import.meta.env.BASE_URL.replace(/\/$/, ""),
  routes: [...PAGES],
});

const RootLayout = (props: ParentProps) => (
  <div class="h-screen w-screen flex">
    <div class="w-64 h-full shrink-0 overflow-auto">
      <Navbar />
    </div>
    <main class="flex-1 overflow-auto bg-gray-50">{props.children}</main>
  </div>
);

export const App = () => {
  return (
    <Errored fallback={(e, r) => <ErrorPage error={e() as Error} reset={r} />}>
      <Router>{(props) => <RootLayout>{props.children}</RootLayout>}</Router>
    </Errored>
  );
};
