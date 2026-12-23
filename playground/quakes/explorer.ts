import { type Accessor, createMemo, createSignal, type Setter } from "solid-js";

import {
  type Area,
  contains,
  COUNT,
  DEPTH,
  HOURS,
  LAT,
  LON,
  MAG,
  MAX_DEPTH,
  PRESETS,
  SPAN,
} from "./catalog";

/** How many days the replay shows at a time. */
export const WINDOW_DAYS = 60;

export type Range = readonly [number, number];

/** Lists of catalog indices, one for each plot. */
export type Explorer = {
  readonly area: Accessor<Area>;
  readonly setArea: Setter<Area>;
  readonly zoom: Accessor<Range | null>;
  readonly setZoom: Setter<Range | null>;
  readonly replay: Accessor<number | null>;
  readonly setReplay: Setter<number | null>;
  readonly minMag: Accessor<number>;
  readonly setMinMag: Setter<number>;
  readonly depths: Accessor<Range | null>;
  readonly setDepths: Setter<Range | null>;
  /** The hours on show: the replay's window, else the timeline's zoom, else all. */
  readonly time: Accessor<Range>;
  /** 1 for each quake inside the area. */
  readonly inArea: Accessor<Uint8Array>;
  readonly world: Accessor<number[]>;
  readonly local: Accessor<number[]>;
  readonly allTime: Accessor<number[]>;
  readonly allMagnitudes: Accessor<number[]>;
  readonly allDepths: Accessor<number[]>;
};

/** The filters a plot is narrowed by. One left out lets everything through. */
type Filters = {
  readonly time?: Range;
  readonly minMag?: number;
  readonly depths?: Range | null;
  readonly area?: Uint8Array;
};

/**
 * Whether two lists hold the same numbers. The lists' memos compare with it, so that a filter
 * change that leaves a plot's quakes as they were does not reach the plot.
 */
export const sameList = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((value, k) => value === b[k]);

const LIST = { equals: sameList };

/** The catalog's quakes that pass some filters. */
const pick = ({ time, minMag = 0, depths, area }: Filters) => {
  const [from, to] = time ?? SPAN;
  const [top, bottom] = depths ?? [0, Infinity];
  const out: number[] = [];
  for (let i = 0; i < COUNT; i++) {
    const hour = HOURS[i]!;
    const depth = DEPTH[i]!;
    if (hour < from || hour > to || MAG[i]! < minMag - 0.01) continue;
    if (depth < top || depth >= bottom || (area && area[i] === 0)) continue;
    out.push(i);
  }
  return out;
};

/**
 * The state the five plots share, and what each of them shows. The plots are linked as a
 * crossfilter: each one is narrowed by the others' filters, never by its own, so the bars outside
 * a filter stay visible and can be picked instead.
 */
export const createExplorer = (): Explorer => {
  // #region linked
  const [area, setArea] = createSignal<Area>(PRESETS[0]!);
  const [zoom, setZoom] = createSignal<Range | null>(null); // hours, from the timeline
  const [replay, setReplay] = createSignal<number | null>(null); // the replay's current hour
  const [minMag, setMinMag] = createSignal(5);
  const [depths, setDepths] = createSignal<Range | null>(null);

  const time = createMemo<Range>(() => {
    const now = replay();
    return now === null ? (zoom() ?? SPAN) : [now - WINDOW_DAYS * 24, now];
  });

  const inArea = createMemo(() => {
    const box = area();
    return Uint8Array.from({ length: COUNT }, (_, i) => (contains(box, LON[i]!, LAT[i]!) ? 1 : 0));
  });

  // Each plot is narrowed by every filter but its own.
  /** The globe: everything but the area, which it draws round. */
  const world = createMemo(() => pick({ time: time(), minMag: minMag(), depths: depths() }), LIST);
  /** The 3D view and the stats: every filter. */
  const local = createMemo(() => {
    const mask = inArea();
    return world().filter((i) => mask[i] === 1);
  }, LIST);
  /** The timeline: all ten years. */
  const allTime = createMemo(() => pick({ minMag: minMag(), depths: depths() }), LIST);
  /** The magnitudes, in the area: every magnitude. */
  const allMagnitudes = createMemo(
    () => pick({ time: time(), depths: depths(), area: inArea() }),
    LIST,
  );
  /** The depths: every depth, in the world and in the area. */
  const allDepths = createMemo(() => pick({ time: time(), minMag: minMag() }), LIST);
  // #endregion

  return {
    area,
    setArea,
    zoom,
    setZoom,
    replay,
    setReplay,
    minMag,
    setMinMag,
    depths,
    setDepths,
    time,
    inArea,
    world,
    local,
    allTime,
    allMagnitudes,
    allDepths,
  };
};

export const DEPTH_BIN = 25;
export const DEPTH_BINS = MAX_DEPTH / DEPTH_BIN;
