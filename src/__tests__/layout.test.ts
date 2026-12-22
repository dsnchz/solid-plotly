import { describe, expect, test } from "vitest";

import { copyOf, isEqual, rangeChanges } from "../layout";
import type { PlotlyLayout } from "../types";

describe("rangeChanges", () => {
  const layout = (xaxis: PlotlyLayout["xaxis"], rest: PlotlyLayout = {}): PlotlyLayout => ({
    title: { text: "Sales" },
    ...rest,
    xaxis,
  });

  test("layouts that say the same have nothing to change", () => {
    expect(rangeChanges(layout({ range: [0, 1] }), layout({ range: [0, 1] }))).toStrictEqual({});
    // A key that is not there and one that is `undefined` say the same.
    expect(rangeChanges({ title: undefined }, {})).toStrictEqual({});
    expect(rangeChanges({}, { title: undefined })).toStrictEqual({});
  });

  test("the ranges of several axes at once", () => {
    const from: PlotlyLayout = { xaxis: { range: [0, 1] }, yaxis2: { range: [0, 1] } };
    const to: PlotlyLayout = { xaxis: { range: [2, 3] }, yaxis2: { range: ["a", "b"] } };

    expect(rangeChanges(from, to)).toStrictEqual({
      "xaxis.range": [2, 3],
      "yaxis2.range": ["a", "b"],
    });
  });

  test("an axis that appears with a range, and one that goes", () => {
    expect(rangeChanges({}, { xaxis: { range: [0, 1] } })).toStrictEqual({ "xaxis.range": [0, 1] });
    expect(rangeChanges({ xaxis: { range: [0, 1] } }, {})).toStrictEqual({
      "xaxis.autorange": true,
    });
  });

  test("autorange is passed on as it is set", () => {
    expect(
      rangeChanges(layout({ range: [0, 1] }), layout({ autorange: "reversed" })),
    ).toStrictEqual({ "xaxis.autorange": "reversed" });
    expect(
      rangeChanges(layout({ range: [0, 1] }), layout({ range: [0, 1], autorange: false })),
    ).toStrictEqual({ "xaxis.range": [0, 1], "xaxis.autorange": false });
  });

  test("anything but a range is not for a relayout of ranges", () => {
    const from = layout({ range: [0, 1], showgrid: true });

    // Something else about the axis.
    expect(rangeChanges(from, layout({ range: [2, 3], showgrid: false }))).toBeUndefined();
    // Something else about the layout.
    expect(
      rangeChanges(from, layout({ range: [2, 3], showgrid: true }, { height: 1 })),
    ).toBeUndefined();
    // A key that is gone.
    expect(rangeChanges(from, { xaxis: { range: [2, 3], showgrid: true } })).toBeUndefined();
    // An axis in name only.
    expect(rangeChanges({ xaxis: [] as never }, { xaxis: [1] as never })).toBeUndefined();
    // Not an axis of the plot: the scene has axes of its own.
    expect(
      rangeChanges(
        { scene: { xaxis: { range: [0, 1] } } },
        { scene: { xaxis: { range: [2, 3] } } },
      ),
    ).toBeUndefined();
  });
});

describe("isEqual", () => {
  test("plain objects and arrays by content, everything else by identity", () => {
    const typed = new Float64Array([1, 2]);
    const handler = () => {};

    expect(
      isEqual({ a: [1, { b: typed, c: handler }] }, { a: [1, { b: typed, c: handler }] }),
    ).toBe(true);
    expect(isEqual({ a: typed }, { a: new Float64Array([1, 2]) })).toBe(false);
    expect(isEqual([1, 2], [1, 2, 3])).toBe(false);
    expect(isEqual([1], { 0: 1 })).toBe(false);
    expect(isEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(isEqual(Object.create(null), {})).toBe(true);
    expect(isEqual(Number.NaN, Number.NaN)).toBe(true);
  });
});

describe("copyOf", () => {
  test("copies plain objects and arrays, and shares the rest", () => {
    const typed = new Float64Array([1, 2]);
    const date = new Date(0);
    const layout = { shapes: [{ x0: date, path: typed }], title: { text: "Sales" } };

    const copy = copyOf(layout);

    expect(copy).toStrictEqual(layout);
    expect(copy.shapes).not.toBe(layout.shapes);
    expect(copy.shapes[0]).not.toBe(layout.shapes[0]);
    expect(copy.title).not.toBe(layout.title);
    expect(copy.shapes[0]!.x0).toBe(date);
    expect(copy.shapes[0]!.path).toBe(typed);
  });
});
