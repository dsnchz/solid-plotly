/**
 * Checks the package as consumers receive it: packs it, installs the tarball into a temporary
 * consumer project, and
 *
 * - checks the tarball holds exactly the published files, and every `exports` target is one;
 * - checks the builds import nothing but the package's dependencies and peers (nothing
 *   undeclared, nothing relative);
 * - type-checks an import of the package with `skipLibCheck: false`, under `bundler` and
 *   `nodenext` resolution, with probes that fail if a public type degraded to `any`. The repo's
 *   own tsconfig skips lib checks, so a broken declaration file would not show there;
 * - compiles `dist/index.jsx` (the `solid` condition) with Solid's compiler for the browser and
 *   for the server, as a consumer's bundler does;
 * - dry-runs the JSR publish of `dist/jsr` (module graph, slow types, published files), on a
 *   copy without a package.json, which the jsr CLI would resolve through instead of `jsr.json`;
 * - checks every range in `jsr.json`'s imports is one the JSR registry can publish. The dry run
 *   is the client half only: the registry generates the documentation after the upload, and
 *   that step fails on any range but an exact version, `^` or `~`.
 *
 * Run after `build`.
 */
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { transformAsync } from "@solidjs/compiler";
import { $ } from "bun";

import jsrConfig from "../jsr.json";
import pkg from "../package.json";

const NAME = pkg.name;
// Linked from this package's node_modules; their own dependencies resolve through the links.
const INSTALLED = [...Object.keys(pkg.dependencies), ...Object.keys(pkg.peerDependencies)];
const PUBLISHED = [
  "LICENSE",
  "README.md",
  "dist/index.d.ts",
  "dist/index.js",
  "dist/index.jsx",
  "llms.txt",
  "package.json",
];
/** The packages each build may import (subpaths included). */
const IMPORTS: Readonly<Record<string, readonly string[]>> = {
  "dist/index.js": ["@dschz/try-catch", "@solidjs/web", "solid-js"],
  "dist/index.jsx": ["@dschz/try-catch", "@solidjs/web", "solid-js"],
  "dist/index.d.ts": ["@solidjs/web", "plotly.js-dist-min"],
};
/**
 * The dependency ranges the JSR registry publishes: an exact version, `^` or `~`. With any other
 * (`>=4.2.0`, `^4 || ^5`, `<5`) the upload is accepted and the publish then fails while the
 * registry generates the documentation ("Failed resolving 'npm:…'"). `*` is refused too.
 */
const JSR_RANGE = /^(?:npm|jsr):(?:@[^/@]+\/)?[^/@]+@[~^]?\d+(?:\.\d+){0,2}(?:-[\w.]+)?(?:\/.*)?$/;

const root = await mkdtemp(join(tmpdir(), "solid-plotly-check-"));
// Not under `root`: the jsr CLI walks up to the nearest package.json.
const jsr = await mkdtemp(join(tmpdir(), "solid-plotly-jsr-"));
const failures: string[] = [];
const bin = (name: string) => join(process.cwd(), "node_modules/.bin", name);

// Type probes stay inside uncalled functions: they assert types, never run.
const consumer = `import Plotly from "plotly.js-dist-min";
import {
  createPlotComponent,
  type PlotComponent,
  type PlotlyData,
  type PlotlyFigure,
  type PlotlyLayout,
  type PlotProps,
} from "${NAME}";

export const Plot: PlotComponent = createPlotComponent(Plotly);
export const LazyPlot: PlotComponent = createPlotComponent(() => import("plotly.js-dist-min"));
export const props = (p: PlotProps): PlotProps => p;
export const data: PlotlyData[] = [{ type: "scatter", y: [1, 2] }];
export const probes = {
  // @ts-expect-error a trace's type is not a number (fails if the data degraded to any)
  data: (): PlotlyData => ({ type: 1 }),
  // @ts-expect-error a layout's title is not a number
  layout: (): PlotlyLayout => ({ title: 1 }),
  // @ts-expect-error the container class is not a number
  class: (p: PlotProps): number => p.class,
  // @ts-expect-error a figure's data are traces, not a string
  figure: (figure: PlotlyFigure): string => figure.data,
  // @ts-expect-error a click handler receives Plotly's event, not a number
  click: (p: PlotProps) => p.onClick?.(1),
  // @ts-expect-error a factory takes a Plotly.js module, or a function that loads one
  factory: () => createPlotComponent({}),
  // @ts-expect-error a component returns an element, not a number
  element: (): number => Plot({ data: [] }),
};
`;

try {
  const packed = (await $`npm pack --silent --pack-destination ${root}`.text()).trim();
  const tarball = join(root, packed);
  const installed = join(root, "node_modules", NAME);
  await $`mkdir -p ${installed} && tar -xzf ${tarball} -C ${installed} --strip-components=1`;

  // Files
  const files = (await $`tar -tzf ${tarball}`.text())
    .trim()
    .split("\n")
    .map((file) => file.replace(/^package\//, ""))
    .sort();
  if (files.join("\n") !== PUBLISHED.join("\n")) {
    failures.push(
      `tarball files:\n  expected ${PUBLISHED.join(", ")}\n  received ${files.join(", ")}`,
    );
  }
  const targets = Object.values(pkg.exports["."]).concat(pkg.main, pkg.module, pkg.types);
  for (const target of targets) {
    if (!files.includes(target.replace(/^\.\//, ""))) {
      failures.push(`package.json points at ${target}, which is not in the tarball`);
    }
  }

  // Imports
  for (const [file, allowed] of Object.entries(IMPORTS)) {
    const code = await readFile(join(installed, file), "utf8");
    const specifiers = new Set(
      [...code.matchAll(/^(?:import|export)\b[^"'\n]*["']([^"'\n]+)["']/gm)].map(
        ([, specifier]) => specifier!,
      ),
    );
    for (const specifier of specifiers) {
      if (!allowed.some((name) => specifier === name || specifier.startsWith(`${name}/`))) {
        failures.push(`${file} imports "${specifier}"`);
      }
    }
  }

  // Types
  for (const name of INSTALLED) {
    await mkdir(dirname(join(root, "node_modules", name)), { recursive: true });
    await symlink(join(process.cwd(), "node_modules", name), join(root, "node_modules", name));
  }
  await writeFile(join(root, "consumer.ts"), consumer);
  await writeFile(join(root, "package.json"), `{ "type": "module" }\n`);
  for (const resolution of ["bundler", "nodenext"]) {
    const config = {
      compilerOptions: {
        module: resolution === "bundler" ? "esnext" : "nodenext",
        moduleResolution: resolution,
        target: "esnext",
        lib: ["esnext", "dom"],
        strict: true,
        skipLibCheck: false,
        esModuleInterop: true,
        noEmit: true,
        types: [],
      },
      files: ["consumer.ts"],
    };
    const tsconfig = join(root, `tsconfig.${resolution}.json`);
    await writeFile(tsconfig, JSON.stringify(config));
    const result = await $`${bin("tsc")} -p ${tsconfig}`.cwd(root).nothrow().quiet();
    if (result.exitCode !== 0) failures.push(`types (${resolution}):\n${result.stdout}`);
  }

  // The `solid` condition, compiled as a consumer's bundler compiles it
  const source = await readFile(join(installed, "dist/index.jsx"), "utf8");
  if (!/<div\b/.test(source)) failures.push("dist/index.jsx: the JSX is already compiled");
  for (const generate of ["dom", "ssr"] as const) {
    const compiled = await transformAsync(source, {
      generate,
      hydratable: true,
      filename: join(installed, "dist/index.jsx"),
    });
    if (!compiled.code?.includes("@solidjs/web") || /<div\s+ref=/.test(compiled.code)) {
      failures.push(`dist/index.jsx: Solid's compiler did not compile it for "${generate}"`);
    }
  }

  // JSR
  for (const [name, specifier] of Object.entries(jsrConfig.imports)) {
    if (!JSR_RANGE.test(specifier)) {
      failures.push(
        `jsr.json: imports["${name}"] is "${specifier}"; the JSR registry publishes only an exact version, ^ or ~ range`,
      );
    }
  }
  await mkdir(join(jsr, "dist"), { recursive: true });
  await cp("dist/jsr", join(jsr, "dist/jsr"), { recursive: true });
  for (const file of ["jsr.json", "README.md", "CHANGELOG.md", "LICENSE", "llms.txt"]) {
    await cp(file, join(jsr, file));
  }
  const publish = await $`${bin("jsr")} publish --dry-run --allow-dirty`
    .cwd(jsr)
    .env({ ...process.env, NO_COLOR: "1" })
    .nothrow()
    .quiet();
  const output = `${publish.stdout}${publish.stderr}`;
  // The marker proves the check ran: a CLI that silently skips the work would still exit 0.
  if (publish.exitCode !== 0 || !output.includes("Checking for slow types")) {
    failures.push(`jsr publish --dry-run:\n${output}`);
  }
} finally {
  await rm(root, { recursive: true, force: true });
  await rm(jsr, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(`Package check failed:\n\n${failures.join("\n\n")}`);
  process.exit(1);
}
console.log(
  `Package check passed: ${PUBLISHED.length} files, types under bundler and nodenext, the solid build for dom and ssr, JSR dry run.`,
);
