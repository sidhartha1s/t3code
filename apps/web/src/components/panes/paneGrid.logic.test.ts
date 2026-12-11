import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { MAIN_CELL, SINGLE_PANE_LAYOUT, type PaneCell } from "../../paneLayout.logic";
import { PANE_MIN_WIDTH_PX, paneGrid, windowControlsOverlap } from "./paneGrid.logic";

const ref = (id: string) =>
  scopeThreadRef(EnvironmentId.make("environment-local"), ThreadId.make(id));
const a = ref("thread-a");
const b = ref("thread-b");
const c = ref("thread-c");
const M = MAIN_CELL;
const columns = (...cells: PaneCell[][]) => ({ columns: cells });
const placed = (layout: { columns: PaneCell[][] }, mainPanelOpen = false) =>
  paneGrid(layout, mainPanelOpen).cells.map((entry) => [
    entry.cell,
    entry.gridColumn,
    entry.gridRow,
  ]);

describe("paneGrid", () => {
  it("gives every column an equal share that never goes under the minimum width", () => {
    const column = `minmax(${PANE_MIN_WIDTH_PX}px, 1fr)`;
    expect(paneGrid(SINGLE_PANE_LAYOUT, false).gridTemplateColumns).toBe(column);
    expect(paneGrid(columns([M], [a], [b], [c], [null]), false).gridTemplateColumns).toBe(
      [column, column, column, column, column].join(" "),
    );
  });

  it("counts the main chat's column as two while its right panel is open", () => {
    expect(paneGrid(columns([a], [M, b], [c]), true).gridTemplateColumns).toBe(
      [
        `minmax(${PANE_MIN_WIDTH_PX}px, 1fr)`,
        `minmax(${PANE_MIN_WIDTH_PX * 2}px, 2fr)`,
        `minmax(${PANE_MIN_WIDTH_PX}px, 1fr)`,
      ].join(" "),
    );
  });

  it("places each cell in its column, the column's height split equally among its cells", () => {
    expect(paneGrid(columns([M], [a, b]), false).gridTemplateRows).toBe(
      "repeat(2, minmax(0, 1fr))",
    );
    expect(placed(columns([M], [a, b]))).toEqual([
      [M, "1", "1 / span 2"],
      [a, "2", "1 / span 1"],
      [b, "2", "2 / span 1"],
    ]);
  });

  it("has enough row tracks for stacks of two and of three side by side", () => {
    const grid = paneGrid(columns([M, a], [b, c, null], [null]), false);
    expect(grid.gridTemplateRows).toBe("repeat(6, minmax(0, 1fr))");
    expect(grid.cells.map((entry) => entry.gridRow)).toEqual([
      "1 / span 3",
      "4 / span 3",
      "1 / span 2",
      "3 / span 2",
      "5 / span 2",
      "1 / span 6",
    ]);
  });
});

describe("windowControlsOverlap", () => {
  // A 1400 px window whose own buttons cover the last 150 px of its top edge.
  const overlap = (cellRight: number, controlsWidth = 150) =>
    windowControlsOverlap({ cellRight, windowRight: 1400, controlsWidth });

  it.each([
    ["a column that ends before the buttons", 1000, 0],
    ["a column that ends where the buttons start", 1250, 0],
    ["a column scrolled part of the way under them", 1300, 50],
    ["the column at the window's right edge", 1400, 150],
    ["a column that runs off the right edge", 1600, 150],
  ])("reserves the covered part for %s", (_name, cellRight, expected) => {
    expect(overlap(cellRight)).toBe(expected);
  });

  it("reserves nothing where the window has no buttons of its own", () => {
    expect(overlap(1400, 0)).toBe(0);
  });
});
