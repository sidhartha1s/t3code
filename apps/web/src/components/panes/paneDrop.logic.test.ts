import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { MAIN_CELL, SINGLE_PANE_LAYOUT, type PaneCell } from "../../paneLayout.logic";
import {
  applyPaneDrop,
  canStack,
  clampIntoBox,
  isSamePaneDropTarget,
  PANE_MIN_HEIGHT_PX,
  previewPaneDrop,
  resolvePaneDropTarget,
  resolvePaneDropZone,
  scrollLeftToShow,
  type PaneDropTarget,
  type PaneDropZone,
} from "./paneDrop.logic";

const ref = (id: string) =>
  scopeThreadRef(EnvironmentId.make("environment-local"), ThreadId.make(id));
const a = ref("thread-a");
const b = ref("thread-b");
const dragged = ref("thread-dragged");
const M = MAIN_CELL;
const columns = (...cells: PaneCell[][]) => ({ columns: cells });

// A pane 400 wide and 800 tall: the strips are 100 px on each side, 200 px at top and bottom.
const pane = { left: 100, right: 500, top: 0, bottom: 800 };
const zoneAt = (
  x: number,
  y: number,
  overrides: { composerTop?: number; stackable?: boolean } = {},
) =>
  resolvePaneDropZone({
    point: { x, y },
    pane,
    composerTop: overrides.composerTop ?? null,
    stackable: overrides.stackable ?? true,
  });

describe("resolvePaneDropZone", () => {
  it.each<[string, number, number, PaneDropZone]>([
    ["the left strip", 150, 400, "left"],
    ["the left strip at the pane's top corner", 100, 0, "left"],
    ["the right strip", 450, 400, "right"],
    ["the right strip at the pane's bottom corner", 500, 800, "right"],
    ["the top strip between the side strips", 300, 100, "above"],
    ["the bottom strip between the side strips", 300, 700, "below"],
    ["the middle", 300, 400, "center"],
    ["just inside the left strip's inner edge", 199, 400, "left"],
    ["just past the left strip's inner edge", 201, 400, "center"],
    ["just past the top strip's inner edge", 300, 201, "center"],
  ])("puts %s in its zone", (_name, x, y, zone) => {
    expect(zoneAt(x, y)).toBe(zone);
  });

  it("has no dead area: every point of the pane is in a zone", () => {
    for (const options of [{}, { stackable: false }, { composerTop: 650 }]) {
      const zones = new Set<PaneDropZone | null>();
      for (let x = pane.left; x <= pane.right; x += 10) {
        for (let y = pane.top; y <= pane.bottom; y += 10) zones.add(zoneAt(x, y, options));
      }
      expect(zones.has(null)).toBe(false);
      // The sweep reaches every zone the pane offers.
      expect([...zones].toSorted()).toEqual(
        options.stackable === false
          ? ["center", "left", "right"]
          : ["above", "below", "center", "left", "right"],
      );
    }
  });

  it("is no zone only outside the pane", () => {
    expect(zoneAt(99, 400)).toBeNull();
    expect(zoneAt(501, 400)).toBeNull();
    expect(zoneAt(300, -1)).toBeNull();
    expect(zoneAt(300, 801)).toBeNull();
  });

  it("ends the bottom strip above the composer, which takes a drop itself", () => {
    // The strips are a quarter of the 600 px above the composer: 150 px each.
    expect(zoneAt(300, 500, { composerTop: 600 })).toBe("below");
    expect(zoneAt(300, 440, { composerTop: 600 })).toBe("center");
    expect(zoneAt(300, 140, { composerTop: 600 })).toBe("above");
    // Beside the composer is still the bottom strip.
    expect(zoneAt(300, 790, { composerTop: 600 })).toBe("below");
  });

  it("gives the top and bottom strips to the center in a column too short to stack", () => {
    expect(zoneAt(300, 100, { stackable: false })).toBe("center");
    expect(zoneAt(300, 700, { stackable: false })).toBe("center");
  });
});

describe("clampIntoBox", () => {
  it.each([
    ["leaves a point of the box where it is", 300, 400, 300, 400, 0],
    ["moves a point on the line beside the box onto its edge", 501, 400, 500, 400, 1],
    [
      "moves a point under the box, on the row's scrollbar, up to its bottom",
      300,
      812,
      300,
      800,
      12,
    ],
    ["moves a point past a corner to the corner", 97, -4, 100, 0, 5],
  ])("%s", (_name, x, y, clampedX, clampedY, distance) => {
    expect(clampIntoBox({ x, y }, pane)).toEqual({ x: clampedX, y: clampedY, distance });
  });
});

describe("canStack", () => {
  it("stacks one more chat only while every chat in the column keeps the minimum height", () => {
    expect(canStack(PANE_MIN_HEIGHT_PX * 2, 1)).toBe(true);
    expect(canStack(PANE_MIN_HEIGHT_PX * 2 - 1, 1)).toBe(false);
    expect(canStack(PANE_MIN_HEIGHT_PX * 3, 2)).toBe(true);
    expect(canStack(PANE_MIN_HEIGHT_PX * 3, 3)).toBe(false);
  });
});

describe("resolvePaneDropTarget", () => {
  const layout = columns([M], [a, b], [null]);
  const target = (at: { column: number; row: number }, zone: PaneDropZone, threadRef = dragged) =>
    resolvePaneDropTarget({ layout, mainRef: ref("thread-main"), threadRef, at, zone });

  it.each<[string, { column: number; row: number }, PaneDropZone, PaneDropTarget]>([
    ["left of the main chat", { column: 0, row: 0 }, "left", { kind: "column", index: 0 }],
    ["right of the main chat", { column: 0, row: 0 }, "right", { kind: "column", index: 1 }],
    ["left of a pane", { column: 1, row: 1 }, "left", { kind: "column", index: 1 }],
    ["right of a pane", { column: 1, row: 0 }, "right", { kind: "column", index: 2 }],
    [
      "above the main chat",
      { column: 0, row: 0 },
      "above",
      { kind: "stack", at: { column: 0, row: 0 } },
    ],
    [
      "under the main chat",
      { column: 0, row: 0 },
      "below",
      { kind: "stack", at: { column: 0, row: 1 } },
    ],
    ["above a pane", { column: 1, row: 1 }, "above", { kind: "stack", at: { column: 1, row: 1 } }],
    ["under a pane", { column: 1, row: 1 }, "below", { kind: "stack", at: { column: 1, row: 2 } }],
    [
      "the center of the main chat",
      { column: 0, row: 0 },
      "center",
      { kind: "replace", at: { column: 0, row: 0 } },
    ],
    [
      "the center of a pane",
      { column: 1, row: 1 },
      "center",
      { kind: "replace", at: { column: 1, row: 1 } },
    ],
  ])("opens a chat dropped %s there", (_name, at, zone, expected) => {
    expect(target(at, zone)).toEqual(expected);
  });

  it("fills an empty cell from any of its zones", () => {
    for (const zone of ["left", "right", "above", "below", "center"] as const) {
      expect(target({ column: 2, row: 0 }, zone)).toEqual({
        kind: "replace",
        at: { column: 2, row: 0 },
      });
    }
  });

  it("points at the cell a chat already has, wherever it is dragged", () => {
    expect(target({ column: 0, row: 0 }, "right", b)).toEqual({
      kind: "shown",
      at: { column: 1, row: 1 },
    });
    expect(target({ column: 1, row: 0 }, "center", ref("thread-main"))).toEqual({
      kind: "shown",
      at: { column: 0, row: 0 },
    });
  });
});

describe("applyPaneDrop", () => {
  const layout = columns([M], [a]);

  it.each<[string, PaneDropTarget, PaneCell[][]]>([
    ["a new first column", { kind: "column", index: 0 }, [[dragged], [M], [a]]],
    ["a new column between two", { kind: "column", index: 1 }, [[M], [dragged], [a]]],
    ["a new last column", { kind: "column", index: 2 }, [[M], [a], [dragged]]],
    ["above the main chat", { kind: "stack", at: { column: 0, row: 0 } }, [[dragged, M], [a]]],
    ["under the main chat", { kind: "stack", at: { column: 0, row: 1 } }, [[M, dragged], [a]]],
    ["under a pane", { kind: "stack", at: { column: 1, row: 1 } }, [[M], [a, dragged]]],
    ["in a pane's place", { kind: "replace", at: { column: 1, row: 0 } }, [[M], [dragged]]],
  ])("opens the chat as %s", (_name, target, expected) => {
    expect(applyPaneDrop(layout, target, dragged)).toEqual({
      layout: columns(...expected),
      navigateTo: null,
    });
  });

  it("splits Single into two columns from the main chat's right strip", () => {
    const target = resolvePaneDropTarget({
      layout: SINGLE_PANE_LAYOUT,
      mainRef: null,
      threadRef: dragged,
      at: { column: 0, row: 0 },
      zone: "right",
    });
    expect(applyPaneDrop(SINGLE_PANE_LAYOUT, target, dragged).layout).toEqual(
      columns([M], [dragged]),
    );
  });

  it("moves the route to a chat dropped on the main chat's center, and keeps the layout", () => {
    expect(applyPaneDrop(layout, { kind: "replace", at: { column: 0, row: 0 } }, dragged)).toEqual({
      layout,
      navigateTo: dragged,
    });
  });

  it("changes nothing for a chat that is on screen already", () => {
    expect(applyPaneDrop(layout, { kind: "shown", at: { column: 1, row: 0 } }, a)).toEqual({
      layout,
      navigateTo: null,
    });
  });
});

describe("previewPaneDrop", () => {
  const layout = columns([M], [a]);

  it("shows a new pane's cell empty, where the pane will be", () => {
    expect(previewPaneDrop(layout, { kind: "column", index: 2 })).toEqual({
      layout: columns([M], [a], [null]),
      at: { column: 2, row: 0 },
    });
    expect(previewPaneDrop(layout, { kind: "stack", at: { column: 1, row: 1 } })).toEqual({
      layout: columns([M], [a, null]),
      at: { column: 1, row: 1 },
    });
  });

  it("marks the cell itself when the chat takes a cell's place or already has one", () => {
    const at = { column: 1, row: 0 };
    expect(previewPaneDrop(layout, { kind: "replace", at })).toEqual({ layout, at });
    expect(previewPaneDrop(layout, { kind: "shown", at })).toEqual({ layout, at });
  });

  it("previews every drop at the cell the dropped chat then has", () => {
    const targets: PaneDropTarget[] = [
      { kind: "column", index: 0 },
      { kind: "column", index: 1 },
      { kind: "column", index: 2 },
      { kind: "stack", at: { column: 0, row: 0 } },
      { kind: "stack", at: { column: 1, row: 1 } },
      { kind: "replace", at: { column: 1, row: 0 } },
    ];
    for (const target of targets) {
      const preview = previewPaneDrop(layout, target);
      const dropped = applyPaneDrop(layout, target, dragged).layout;
      expect(dropped.columns[preview.at.column]?.[preview.at.row]).toEqual(dragged);
      expect(dropped.columns.map((cells) => cells.length)).toEqual(
        preview.layout.columns.map((cells) => cells.length),
      );
    }
  });
});

describe("isSamePaneDropTarget", () => {
  it("tells targets apart by kind and place", () => {
    const at = { column: 1, row: 0 };
    expect(isSamePaneDropTarget({ kind: "column", index: 1 }, { kind: "column", index: 1 })).toBe(
      true,
    );
    expect(isSamePaneDropTarget({ kind: "column", index: 1 }, { kind: "column", index: 2 })).toBe(
      false,
    );
    expect(isSamePaneDropTarget({ kind: "stack", at }, { kind: "stack", at: { ...at } })).toBe(
      true,
    );
    expect(isSamePaneDropTarget({ kind: "stack", at }, { kind: "replace", at })).toBe(false);
    expect(
      isSamePaneDropTarget({ kind: "stack", at }, { kind: "stack", at: { column: 1, row: 1 } }),
    ).toBe(false);
    expect(isSamePaneDropTarget({ kind: "column", index: 1 }, { kind: "stack", at })).toBe(false);
  });
});

describe("scrollLeftToShow", () => {
  // A row scrolled 200 px in a view 1000 px wide shows 200 to 1200.
  const scroll = (cellLeft: number, cellRight: number) =>
    scrollLeftToShow({ scrollLeft: 200, viewWidth: 1000, cellLeft, cellRight });

  it.each([
    ["stays for a cell in view", 400, 800, 200],
    ["stays for a cell that just fits", 200, 1200, 200],
    ["scrolls right until a cell past the right edge ends at it", 1100, 1500, 500],
    ["scrolls left to the start of a cell cut off on the left", 0, 400, 0],
    ["shows a cell wider than the view from its left edge", 1100, 2300, 1100],
  ])("%s", (_name, cellLeft, cellRight, expected) => {
    expect(scroll(cellLeft, cellRight)).toBe(expected);
  });
});
