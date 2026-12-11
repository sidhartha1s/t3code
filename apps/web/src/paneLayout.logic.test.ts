import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  applyShape,
  canOpenInPane,
  clearPane,
  decodePaneLayout,
  followMainChat,
  isOnScreen,
  PANE_SHAPES,
  setPane,
  SINGLE_PANE_LAYOUT,
} from "./paneLayout.logic";

const environmentId = EnvironmentId.make("environment-local");
const ref = (id: string) => scopeThreadRef(environmentId, ThreadId.make(id));
const a = ref("thread-a");
const b = ref("thread-b");

describe("applyShape", () => {
  it("gives every shape one cell fewer than its grid, since the route's thread has the first", () => {
    expect(PANE_SHAPES.map((shape) => applyShape(SINGLE_PANE_LAYOUT, shape).panes.length)).toEqual(
      PANE_SHAPES.map((shape) => shape.cols * shape.rows - 1),
    );
  });

  it("keeps each chat in its cell when the window grows", () => {
    const columns = { cols: 2, rows: 1, panes: [a] };
    expect(applyShape(columns, { cols: 2, rows: 2 })).toEqual({
      cols: 2,
      rows: 2,
      panes: [a, null, null],
    });
  });

  it("keeps open chats ahead of empty cells when the window shrinks", () => {
    const grid = { cols: 2, rows: 2, panes: [null, a, b] };
    expect(applyShape(grid, { cols: 2, rows: 1 })).toEqual({ cols: 2, rows: 1, panes: [a] });
    expect(applyShape(grid, { cols: 1, rows: 1 })).toEqual(SINGLE_PANE_LAYOUT);
  });
});

describe("setPane", () => {
  const grid = { cols: 2, rows: 2, panes: [a, null, null] };

  it("puts a chat in an empty pane and replaces the chat in a taken one", () => {
    expect(setPane(grid, 2, b).panes).toEqual([a, null, b]);
    expect(setPane(grid, 0, b).panes).toEqual([b, null, null]);
  });

  it("never shows one chat in two panes", () => {
    expect(setPane(grid, 1, a)).toBe(grid);
  });

  it("ignores a cell the shape does not have", () => {
    expect(setPane(grid, 3, b)).toBe(grid);
    expect(setPane(grid, -1, b)).toBe(grid);
  });
});

describe("clearPane", () => {
  it("empties one pane and leaves the others where they are", () => {
    expect(clearPane({ cols: 2, rows: 2, panes: [a, b, null] }, 0).panes).toEqual([null, b, null]);
  });
});

describe("isOnScreen", () => {
  const columns = { cols: 2, rows: 1, panes: [a] };

  it("finds a chat in a pane or in the main cell, and no other", () => {
    expect(isOnScreen(columns, a, null)).toBe(true);
    expect(isOnScreen(columns, b, b)).toBe(true);
    expect(isOnScreen(columns, b, null)).toBe(false);
  });
});

describe("canOpenInPane", () => {
  const grid = { cols: 2, rows: 2, panes: [a, null, null] };

  it("needs an empty pane", () => {
    expect(canOpenInPane(grid, b, null)).toBe(true);
    expect(canOpenInPane({ cols: 2, rows: 1, panes: [a] }, b, null)).toBe(false);
    expect(canOpenInPane(SINGLE_PANE_LAYOUT, b, null)).toBe(false);
  });

  it("refuses a chat that is already on screen", () => {
    expect(canOpenInPane(grid, a, null)).toBe(false);
    expect(canOpenInPane(grid, b, b)).toBe(false);
  });
});

describe("followMainChat", () => {
  const c = ref("thread-c");

  it("trades places when the route moves to a chat in a pane, and back again", () => {
    const grid = { cols: 2, rows: 2, panes: [null, b, c] };
    // Make main, the sidebar or a shortcut: A was main, B leaves its pane and A takes it.
    const madeMain = followMainChat(grid, a, b);
    expect(madeMain.panes).toEqual([null, a, c]);
    // Browser Back: A is main again and B is back in its pane, not gone from the grid.
    expect(followMainChat(madeMain, b, a).panes).toEqual([null, b, c]);
  });

  it("leaves the panes alone when the new main chat is in none of them", () => {
    const grid = { cols: 2, rows: 1, panes: [b] };
    expect(followMainChat(grid, a, c)).toBe(grid);
    expect(followMainChat(grid, b, null)).toBe(grid);
    expect(followMainChat(grid, b, b)).toBe(grid);
  });

  it("empties the pane when there is no main chat to trade, or it is in another pane", () => {
    const grid = { cols: 2, rows: 2, panes: [b, a, null] };
    expect(followMainChat(grid, null, b).panes).toEqual([null, a, null]);
    expect(followMainChat(grid, a, b).panes).toEqual([null, a, null]);
  });
});

describe("decodePaneLayout", () => {
  it("restores a stored layout with its chats", () => {
    const stored = JSON.parse(JSON.stringify({ cols: 2, rows: 2, panes: [a, null, b] }));
    expect(decodePaneLayout(stored)).toEqual({ cols: 2, rows: 2, panes: [a, null, b] });
  });

  it.each([
    ["nothing stored", undefined],
    ["another type", "2x2"],
    ["a missing field", { cols: 2, rows: 2 }],
    ["a malformed chat", { cols: 2, rows: 1, panes: [{ threadId: 7 }] }],
    ["a shape the menu does not offer", { cols: 5, rows: 5, panes: [] }],
  ])("gives Single for %s", (_name, stored) => {
    expect(decodePaneLayout(stored)).toEqual(SINGLE_PANE_LAYOUT);
  });

  it("fits the stored cells to the shape", () => {
    expect(decodePaneLayout({ cols: 2, rows: 1, panes: [] })).toEqual({
      cols: 2,
      rows: 1,
      panes: [null],
    });
    expect(decodePaneLayout({ cols: 2, rows: 1, panes: [null, a, b] }).panes).toEqual([a]);
  });
});
