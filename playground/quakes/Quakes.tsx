import "./quakes.css";

import { createMemo, createSignal, For, onSettled, Show } from "solid-js";

import { EXAMPLES } from "../examples";
import { withBase } from "../paths";
import { dayOf, DEPTH, HOURS, MAG, placeOf, PRESETS, SPAN } from "./catalog";
import { Depths } from "./Depths";
import { createExplorer, WINDOW_DAYS } from "./explorer";
import explorerSource from "./explorer.ts?raw";
import { Globe } from "./Globe";
import { Live } from "./Live";
import { COMPLETE, createBValue, Magnitudes } from "./Magnitudes";
import { calls } from "./plotly";
import { Slab } from "./Slab";
import { Timeline } from "./Timeline";

const REPO = "https://github.com/dsnchz/solid-plotly";
const INSTALL = "npm install @dschz/solid-plotly plotly.js-dist-min";

/** The part of the explorer's source that links the plots. */
const LINKED_SOURCE = explorerSource
  .split("// #region linked\n")[1]!
  .split("  // #endregion")[0]!
  .replace(/^ {2}/gm, "")
  .trim();

/** How far the replay moves on each tick: a week, twelve times a second. */
const STEP_HOURS = 7 * 24;
const TICK_MS = 80;

const count = new Intl.NumberFormat("en-US");

const Install = () => {
  const [copied, setCopied] = createSignal(false);
  const copy = async () => {
    await navigator.clipboard.writeText(INSTALL);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button type="button" class="install" title="Copy" onClick={copy}>
      <code>{INSTALL}</code>
      <span>{copied() ? "Copied" : "Copy"}</span>
    </button>
  );
};

export const Quakes = () => {
  const explorer = createExplorer();
  const fit = createBValue(explorer);
  const [drawing, setDrawing] = createSignal(false);
  const [playing, setPlaying] = createSignal(false);

  // The replay: a timer that moves a window of WINDOW_DAYS across the decade.
  let timer: ReturnType<typeof setInterval> | undefined;
  const pause = () => {
    clearInterval(timer);
    timer = undefined;
    setPlaying(false);
  };
  const play = () => {
    let now = explorer.replay() ?? (explorer.zoom()?.[0] ?? 0) + WINDOW_DAYS * 24;
    if (now >= SPAN[1]) now = WINDOW_DAYS * 24;
    explorer.setReplay(now);
    setPlaying(true);
    timer = setInterval(() => {
      now = Math.min(SPAN[1], now + STEP_HOURS);
      explorer.setReplay(now);
      if (now === SPAN[1]) pause();
    }, TICK_MS);
  };
  const stop = () => {
    pause();
    explorer.setReplay(null);
  };
  onSettled(() => () => clearInterval(timer));

  const largest = createMemo(() => {
    let best: number | undefined;
    for (const i of explorer.local()) if (best === undefined || MAG[i]! > MAG[best]!) best = i;
    return best === undefined
      ? undefined
      : { mag: MAG[best]!, place: placeOf(best), day: dayOf(HOURS[best]!) };
  });
  const deepest = createMemo(() =>
    explorer.local().reduce((deep, i) => Math.max(deep, DEPTH[i]!), 0),
  );
  const period = createMemo(() => {
    const [from, to] = explorer.time();
    return from === SPAN[0] && to === SPAN[1] ? "2016 – 2025" : `${dayOf(from)} – ${dayOf(to)}`;
  });

  return (
    <main class="quakes">
      <header class="intro">
        <div>
          <p class="kicker">solid-plotly</p>
          <h1>Ten years of earthquakes, under your hand</h1>
          <p>
            Plotly.js charts as Solid components. Every earthquake of magnitude 5 and up since 2016,{" "}
            {count.format(HOURS.length)} of them, in five plots that filter one another. Turn the
            globe, click a quake or draw round some, and watch the plate beneath them go down in 3D.
          </p>
        </div>
        <nav>
          <a class="primary" href={REPO}>
            GitHub
          </a>
          <a href={`${REPO}/blob/main/playground/quakes`}>See this page's code</a>
          <Install />
        </nav>
      </header>

      <section class="controls" aria-label="Filters">
        <div class="areas">
          <For each={PRESETS}>
            {(preset) => (
              <button
                type="button"
                class="chip"
                aria-pressed={explorer.area().name === preset.name ? "true" : "false"}
                onClick={() => explorer.setArea(preset)}
              >
                {preset.name}
              </button>
            )}
          </For>
        </div>
        <div class="tools">
          <div class="toggle" role="group" aria-label="What dragging the globe does">
            <button
              type="button"
              aria-pressed={drawing() ? "false" : "true"}
              onClick={() => setDrawing(false)}
            >
              Turn the globe
            </button>
            <button
              type="button"
              aria-pressed={drawing() ? "true" : "false"}
              onClick={() => setDrawing(true)}
            >
              Draw round quakes
            </button>
          </div>
          <label class="slider">
            <span>
              From <b>M{explorer.minMag().toFixed(1)}</b>
            </span>
            <input
              type="range"
              min={COMPLETE}
              max="8"
              step="0.1"
              value={explorer.minMag()}
              onInput={(event) => explorer.setMinMag(Number(event.currentTarget.value))}
            />
          </label>
          <Show when={explorer.depths()}>
            {(band) => (
              <button
                type="button"
                class="chip"
                aria-pressed="true"
                onClick={() => explorer.setDepths(null)}
              >
                {band()[0]}–{band()[1]} km ✕
              </button>
            )}
          </Show>
          <button type="button" class="play" onClick={() => (playing() ? pause() : play())}>
            {playing() ? "Pause" : explorer.replay() === null ? "▶ Replay the decade" : "▶ Go on"}
          </button>
          <Show when={explorer.replay() !== null}>
            <button type="button" class="link" onClick={stop}>
              Stop
            </button>
          </Show>
        </div>
      </section>

      <section class="stats" aria-label="The area in numbers">
        <div>
          <b>{count.format(explorer.local().length)}</b>
          <span>
            quakes in {explorer.area().name}, of {count.format(explorer.world().length)} ·{" "}
            {period()}
          </span>
        </div>
        <div>
          <Show when={largest()} fallback={<b>–</b>}>
            {(quake) => (
              <>
                <b>M{quake().mag.toFixed(1)}</b>
                <span>
                  the largest: {quake().place}, {quake().day}
                </span>
              </>
            )}
          </Show>
        </div>
        <div>
          <b>{deepest()} km</b>
          <span>the deepest</span>
        </div>
        <div>
          <b>{fit() ? `b = ${fit()!.b.toFixed(2)}` : "b = –"}</b>
          <span>
            {fit() ? `± ${fit()!.error.toFixed(2)}, ` : "too few quakes, "}
            Gutenberg–Richter
          </span>
        </div>
        <div class="calls">
          <b>{count.format(calls().react)}</b>
          <span>
            updates by <code>Plotly.react</code>, {calls().relayout} relayouts, {calls().newPlot}{" "}
            plots drawn from scratch
          </span>
        </div>
      </section>

      <section class="board">
        <figure class="panel globe">
          <figcaption>
            The world <small>plate edges in grey, trenches in red</small>
          </figcaption>
          <div class="frame">
            <Globe explorer={explorer} drawing={drawing()} />
          </div>
        </figure>
        <figure class="panel slab">
          <figcaption>
            {explorer.area().name}, in depth <small>depth stretched · drag to turn</small>
          </figcaption>
          <div class="frame">
            <Slab explorer={explorer} />
          </div>
        </figure>
        <figure class="panel timeline">
          <figcaption>
            Week by week <small>drag across to pick a period · double-click for all of it</small>
          </figcaption>
          <div class="frame">
            <Timeline explorer={explorer} />
          </div>
        </figure>
        <figure class="panel magnitudes">
          <figcaption>
            Magnitudes <small>click a bar to start there</small>
          </figcaption>
          <div class="frame">
            <Magnitudes explorer={explorer} fit={fit()} />
          </div>
        </figure>
        <figure class="panel depths">
          <figcaption>
            Depths <small>click a band</small>
          </figcaption>
          <div class="frame">
            <Depths explorer={explorer} />
          </div>
        </figure>
        <figure class="panel live">
          <figcaption>
            This week, live from USGS <small>click one to go there</small>
          </figcaption>
          <Live explorer={explorer} />
        </figure>
      </section>

      <section class="chapter">
        <h2>All it takes to link them</h2>
        <p>
          The plots share a few signals. Each one reads its list of quakes from a memo, and gives{" "}
          <code>{"<Plot>"}</code> new <code>data</code>: nothing tells a plot to update, and a plot
          that has not changed is not touched. This is the code that links them, as it runs:
        </p>
        <pre tabindex="0">
          <code>{LINKED_SOURCE}</code>
        </pre>
        <p class="more">
          Smaller examples:{" "}
          <For each={EXAMPLES}>
            {(example, index) => (
              <>
                {index() > 0 && " · "}
                <a href={withBase(example.path)}>{example.name}</a>
              </>
            )}
          </For>
        </p>
      </section>

      <footer>
        Earthquakes: <a href="https://earthquake.usgs.gov/fdsnws/event/1/">USGS</a> (public domain).
        Plate boundaries: Peter Bird's PB2002, as packaged by{" "}
        <a href="https://github.com/fraxen/tectonicplates">fraxen/tectonicplates</a> (ODC-By).
        Coastline: Natural Earth.
      </footer>
    </main>
  );
};
