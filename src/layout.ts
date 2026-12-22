import type { PlotlyLayout } from "./types";

type Plain = Record<string, unknown>;

const isPlain = (value: unknown): value is Plain => {
  if (typeof value !== "object" || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
};

/**
 * A copy of a layout for Plotly to keep. Plotly writes into the layout it is given (the type it
 * detects for an axis, the range it computes or the user zooms to, renamed keys), and the
 * component compares each new `layout` prop with the previous one, which therefore has to stay
 * as the app wrote it. Plain objects and arrays are copied; everything else is shared.
 */
export const copyOf = <T>(value: T): T => {
  if (Array.isArray(value)) return value.map(copyOf) as T;
  if (!isPlain(value)) return value;

  const copy: Plain = {};
  for (const key of Object.keys(value)) copy[key] = copyOf(value[key]);
  return copy as T;
};

/** Whether two values say the same thing: plain objects and arrays by content, the rest by identity. */
export const isEqual = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;

  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((item, i) => isEqual(item, b[i]));
  }
  if (!isPlain(a) || !isPlain(b)) return false;

  // A key that is absent and one that is `undefined` say the same.
  for (const key of Object.keys(a)) if (!isEqual(a[key], b[key])) return false;
  for (const key of Object.keys(b)) if (!(key in a) && b[key] !== undefined) return false;
  return true;
};

/** The cartesian axes of a layout: `xaxis`, `yaxis2`, ... */
const AXIS = /^[xy]axis\d*$/;

/** A `Plotly.relayout` update of nothing but axis ranges: `{ "xaxis.range": [0, 10] }`. */
export type RangeChanges = Record<string, unknown>;

/**
 * What takes one layout to another when they differ in the ranges of their axes only: the
 * update for `Plotly.relayout`, empty when the two say the same. `undefined` when they differ in
 * anything else.
 *
 * Ranges get this treatment because Plotly has a fast path for them: a relayout of axis ranges
 * alone skips the pass over every trace's defaults that any other update starts with, and
 * redraws those axes only.
 */
export const rangeChanges = (from: PlotlyLayout, to: PlotlyLayout): RangeChanges | undefined => {
  const before: Plain = from;
  const after: Plain = to;
  const changes: RangeChanges = {};

  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const a = before[key] ?? {};
    const b = after[key] ?? {};
    if (!AXIS.test(key) || !isPlain(a) || !isPlain(b)) {
      if (isEqual(before[key], after[key])) continue;
      return undefined;
    }

    const { range: range0, autorange: auto0, ...rest0 } = a;
    const { range, autorange, ...rest } = b;
    if (!isEqual(rest0, rest)) return undefined;
    if (isEqual(range0, range) && auto0 === autorange) continue;

    if (range !== undefined) changes[`${key}.range`] = copyOf(range);
    // Neither a range nor a say on autorange: the axis is back to ranging itself.
    if (autorange !== undefined || range === undefined) {
      changes[`${key}.autorange`] = autorange ?? true;
    }
  }

  return changes;
};
