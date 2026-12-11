import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  applyShape,
  canOpenInPane,
  clearPane,
  decodePaneLayout,
  firstEmptyCell,
  followMainChat,
  isOnScreen,
  isShape,
  isSplit,
  MAIN_CELL,
  PANE_SHAPES,
  paneOf,
  setPane,
  SINGLE_PANE_LAYOUT,
  type PaneCell,
} from "./paneLayout.logic";

const environmentId = EnvironmentId.make("environment-local");
const ref = (id: string) => scopeThreadRef(environmentId, ThreadId.make(id));
const a = ref("thread-a");
const b = ref("thread-b");
const c = ref("thread-c");
const M = MAIN_CELL;
const columns = (...cells: PaneCell[][]) => ({ columns: cells });

describe("isSplit", () => {
  it("is false for the main chat alone and true for a second column or a second row", () => {
    expect(isSplit(SINGLE_PANE_LAYOUT)).toBe(false);
    expect(isSplit(columns([M], [null]))).toBe(true);
    expect(isSplit(columns([M, a]))).toBe(true);
  });
});

describe("applyShape", () => {
  it("gives every shape its columns and rows, with the main chat in one cell", () => {
    for (const shape of PANE_SHAPES) {
      const shaped = applyShape(SINGLE_PANE_LAYOUT, shape);
      expect(isShape(shaped, shape)).toBe(true);
      expect(shaped.columns.flat().filter((cell) => cell === M)).toHaveLength(1);
    }
  });

  it("keeps each chat in its cell when the window grows", () => {
    expect(applyShape(columns([M], [a]), { cols: 2, rows: 2 })).toEqual(
      columns([M, null], [a, null]),
    );
  });

  it("keeps open chats ahead of empty cells when the window shrinks", () => {
    // Reading order is a row at a time: main, the empty cell beside it, then A and B under them.
    const grid = columns([M, a], [null, b]);
    expect(applyShape(grid, { cols: 2, rows: 1 })).toEqual(columns([M], [a]));
    expect(applyShape(grid, { cols: 1, rows: 1 })).toEqual(SINGLE_PANE_LAYOUT);
  });

  it("turns many columns into a preset without closing the main chat", () => {
    const wide = columns([a], [b, c], [M]);
    expect(applyShape(wide, { cols: 2, rows: 1 })).toEqual(columns([a], [M]));
    expect(applyShape(wide, { cols: 1, rows: 1 })).toEqual(SINGLE_PANE_LAYOUT);
    expect(applyShape(wide, { cols: 2, rows: 2 })).toEqual(columns([a, M], [b, c]));
  });

  it("matches a shape only when every column has that many rows", () => {
    expect(isShape(columns([M], [a]), { cols: 2, rows: 1 })).toBe(true);
    expect(isShape(columns([M], [a, b]), { cols: 2, rows: 1 })).toBe(false);
    expect(isShape(columns([M], [a, b]), { cols: 2, rows: 2 })).toBe(false);
  });
});

describe("setPane", () => {
  const grid = columns([M, null], [a, null]);

  it("puts a chat in an empty pane and replaces the chat in a taken one", () => {
    expect(setPane(grid, { column: 1, row: 1 }, b)).toEqual(columns([M, null], [a, b]));
    expect(setPane(grid, { column: 1, row: 0 }, b)).toEqual(columns([M, null], [b, null]));
  });

  it("never shows one chat in two panes", () => {
    expect(setPane(grid, { column: 0, row: 1 }, a)).toBe(grid);
  });

  it("ignores a place with no pane: none, outside the columns, or the main chat's cell", () => {
    expect(setPane(grid, null, b)).toBe(grid);
    expect(setPane(grid, { column: 2, row: 0 }, b)).toBe(grid);
    expect(setPane(grid, { column: 0, row: 2 }, b)).toBe(grid);
    expect(setPane(grid, { column: 0, row: 0 }, b)).toBe(grid);
  });
});

describe("clearPane", () => {
  it("empties one pane and leaves the others where they are", () => {
    expect(clearPane(columns([M, b], [a, null]), { column: 1, row: 0 })).toEqual(
      columns([M, b], [null, null]),
    );
  });

  it("leaves the main chat's cell alone", () => {
    const grid = columns([M], [a]);
    expect(clearPane(grid, { column: 0, row: 0 })).toBe(grid);
  });
});

describe("firstEmptyCell", () => {
  it("finds the first empty cell in reading order, or none", () => {
    expect(firstEmptyCell(columns([M, null], [null, a]))).toEqual({ column: 1, row: 0 });
    expect(firstEmptyCell(columns([M], [a]))).toBeNull();
  });
});

describe("isOnScreen", () => {
  const split = columns([M], [a]);

  it("finds a chat in a pane or in the main cell, and no other", () => {
    expect(isOnScreen(split, a, null)).toBe(true);
    expect(isOnScreen(split, b, b)).toBe(true);
    expect(isOnScreen(split, b, null)).toBe(false);
    expect(paneOf(split, a)).toEqual({ column: 1, row: 0 });
    expect(paneOf(split, b)).toBeNull();
  });
});

describe("canOpenInPane", () => {
  const grid = columns([M, null], [a, null]);

  it("needs an empty pane", () => {
    expect(canOpenInPane(grid, b, null)).toBe(true);
    expect(canOpenInPane(columns([M], [a]), b, null)).toBe(false);
    expect(canOpenInPane(SINGLE_PANE_LAYOUT, b, null)).toBe(false);
  });

  it("refuses a chat that is already on screen", () => {
    expect(canOpenInPane(grid, a, null)).toBe(false);
    expect(canOpenInPane(grid, b, b)).toBe(false);
  });
});

describe("followMainChat", () => {
  it("trades places when the route moves to a chat in a pane, and back again", () => {
    const grid = columns([M, b], [null, c]);
    // Make main, the sidebar or a shortcut: A was main, B leaves its pane and A takes it.
    const madeMain = followMainChat(grid, a, b);
    expect(madeMain).toEqual(columns([M, a], [null, c]));
    // Browser Back: A is main again and B is back in its pane, not gone from the window.
    expect(followMainChat(madeMain, b, a)).toEqual(grid);
  });

  it("leaves the panes alone when the new main chat is in none of them", () => {
    const grid = columns([M], [b]);
    expect(followMainChat(grid, a, c)).toBe(grid);
    expect(followMainChat(grid, b, null)).toBe(grid);
    expect(followMainChat(grid, b, b)).toBe(grid);
  });

  it("empties the pane when there is no main chat to trade, or it is in another pane", () => {
    const grid = columns([M, a], [b, null]);
    expect(followMainChat(grid, null, b)).toEqual(columns([M, a], [null, null]));
    expect(followMainChat(grid, a, b)).toEqual(columns([M, a], [null, null]));
  });
});

describe("decodePaneLayout", () => {
  // What local storage hands back: the layout after a round trip through JSON.
  const stored = (layout: unknown) =>
    layout === undefined ? undefined : JSON.parse(JSON.stringify(layout));

  it("restores stored columns with their chats, however many", () => {
    const layout = columns([a], [M, b], [null], [c]);
    expect(decodePaneLayout(stored(layout))).toEqual(layout);
  });

  it("turns a grid stored before columns into columns, every chat in the cell it had", () => {
    // The grid's cells ran a row at a time, the main chat first: A top right, B bottom left.
    expect(decodePaneLayout(stored({ cols: 2, rows: 2, panes: [a, b, null] }))).toEqual(
      columns([M, b], [a, null]),
    );
    expect(decodePaneLayout(stored({ cols: 2, rows: 1, panes: [a] }))).toEqual(columns([M], [a]));
    expect(decodePaneLayout(stored({ cols: 1, rows: 2, panes: [a] }))).toEqual(columns([M, a]));
    expect(decodePaneLayout(stored({ cols: 1, rows: 1, panes: [] }))).toEqual(SINGLE_PANE_LAYOUT);
  });

  it("fits a stored grid's cells to its shape", () => {
    expect(decodePaneLayout({ cols: 2, rows: 1, panes: [] })).toEqual(columns([M], [null]));
    expect(decodePaneLayout({ cols: 2, rows: 1, panes: [null, a, b] })).toEqual(columns([M], [a]));
  });

  it.each([
    ["nothing stored", undefined],
    ["another type", "2x2"],
    ["a grid with a missing field", { cols: 2, rows: 2 }],
    ["a grid with a malformed chat", { cols: 2, rows: 1, panes: [{ threadId: 7 }] }],
    ["a grid shape that was never offered", { cols: 5, rows: 5, panes: [] }],
    ["a grid with one chat in two cells", { cols: 2, rows: 2, panes: [a, a, null] }],
    ["columns with a malformed cell", { columns: [[M], [{ threadId: 7 }]] }],
    ["columns without the main chat", { columns: [[a], [b]] }],
    ["columns with two main chats", { columns: [[M], [M]] }],
    ["a column without cells", { columns: [[M], []] }],
    ["no columns", { columns: [] }],
    ["one chat in two panes", { columns: [[M], [a], [a]] }],
  ])("gives Single for %s", (_name, layout) => {
    expect(decodePaneLayout(stored(layout))).toEqual(SINGLE_PANE_LAYOUT);
  });
});
