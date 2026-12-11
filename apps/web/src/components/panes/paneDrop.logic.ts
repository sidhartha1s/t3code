import type { ScopedThreadRef } from "@t3tools/contracts";

import {
  cellOf,
  MAIN_CELL,
  setPane,
  type PaneCell,
  type PaneCellAt,
  type PaneLayout,
} from "../../paneLayout.logic";

/** The part of a pane a dragged chat is over. Every point of a pane is in one. */
export type PaneDropZone = "left" | "right" | "above" | "below" | "center";

/** How far an edge's strip reaches into the pane, as a share of its width or height. */
const EDGE_SHARE = 0.25;

/** The shortest a pane gets: a column stacks one more chat only while each keeps this much. */
export const PANE_MIN_HEIGHT_PX = 240;

export function canStack(columnHeight: number, cellCount: number): boolean {
  return columnHeight / (cellCount + 1) >= PANE_MIN_HEIGHT_PX;
}

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * The zone of a pane under `point`: the left and right strips, then the top and bottom strips
 * between them, then the center. Null only outside the pane. The composer takes a drop itself, so
 * the bottom strip ends above it (`composerTop`). A column too short for one more chat has no top
 * and bottom strips; the center takes their place.
 */
export function resolvePaneDropZone(input: {
  readonly point: { readonly x: number; readonly y: number };
  readonly pane: Box;
  readonly composerTop: number | null;
  readonly stackable: boolean;
}): PaneDropZone | null {
  const { point, pane } = input;
  if (point.x < pane.left || point.x > pane.right || point.y < pane.top || point.y > pane.bottom) {
    return null;
  }
  const across = (point.x - pane.left) / (pane.right - pane.left);
  if (across < EDGE_SHARE) return "left";
  if (across > 1 - EDGE_SHARE) return "right";
  if (!input.stackable) return "center";
  const bottom = Math.max(input.composerTop ?? pane.bottom, pane.top + 1);
  const down = (point.y - pane.top) / (bottom - pane.top);
  if (down < EDGE_SHARE) return "above";
  return down > 1 - EDGE_SHARE ? "below" : "center";
}

/**
 * The point moved into the box by the shortest way, and how far that was. The line between two
 * panes and the row's scrollbar belong to no pane, so a point there counts for the nearest one.
 */
export function clampIntoBox(
  point: { readonly x: number; readonly y: number },
  box: Box,
): { readonly x: number; readonly y: number; readonly distance: number } {
  const x = Math.min(Math.max(point.x, box.left), box.right);
  const y = Math.min(Math.max(point.y, box.top), box.bottom);
  return { x, y, distance: Math.hypot(point.x - x, point.y - y) };
}

/** What releasing a dragged chat would do. */
export type PaneDropTarget =
  /** Opens it in a new column, which becomes the column at `index`. */
  | { readonly kind: "column"; readonly index: number }
  /** Opens it in a new cell of an existing column, which becomes the cell at `at`. */
  | { readonly kind: "stack"; readonly at: PaneCellAt }
  /** Shows it in the cell at `at` instead of the chat there. */
  | { readonly kind: "replace"; readonly at: PaneCellAt }
  /** Nothing to open: the chat is on screen already, in the cell at `at`. */
  | { readonly kind: "shown"; readonly at: PaneCellAt };

/**
 * What a chat dragged over `zone` of the cell at `at` would do. A chat that is on screen already
 * points at its own cell wherever it is dragged, so no chat shows twice. An empty cell is filled
 * from any zone.
 */
export function resolvePaneDropTarget(input: {
  readonly layout: PaneLayout;
  readonly mainRef: ScopedThreadRef | null;
  readonly threadRef: ScopedThreadRef;
  readonly at: PaneCellAt;
  readonly zone: PaneDropZone;
}): PaneDropTarget {
  const { layout, at, zone } = input;
  const shownAt = cellOf(layout, input.threadRef, input.mainRef);
  if (shownAt !== null) return { kind: "shown", at: shownAt };
  if (layout.columns[at.column]?.[at.row] === null) return { kind: "replace", at };
  switch (zone) {
    case "left":
      return { kind: "column", index: at.column };
    case "right":
      return { kind: "column", index: at.column + 1 };
    case "above":
      return { kind: "stack", at };
    case "below":
      return { kind: "stack", at: { column: at.column, row: at.row + 1 } };
    case "center":
      return { kind: "replace", at };
  }
}

export function isSamePaneDropTarget(a: PaneDropTarget, b: PaneDropTarget): boolean {
  if (a.kind === "column" || b.kind === "column") {
    return a.kind === "column" && b.kind === "column" && a.index === b.index;
  }
  return a.kind === b.kind && a.at.column === b.at.column && a.at.row === b.at.row;
}

function insertCell(
  layout: PaneLayout,
  target: Extract<PaneDropTarget, { kind: "column" | "stack" }>,
  cell: PaneCell,
): PaneLayout {
  if (target.kind === "column") {
    return { columns: layout.columns.toSpliced(target.index, 0, [cell]) };
  }
  return {
    columns: layout.columns.map((cells, column) =>
      column === target.at.column ? cells.toSpliced(target.at.row, 0, cell) : cells,
    ),
  };
}

/**
 * The window as it would be after the drop, and the cell the dragged chat would have in it. A new
 * pane's cell is there empty, so the preview is laid out by the rules the pane itself will be.
 */
export function previewPaneDrop(
  layout: PaneLayout,
  target: PaneDropTarget,
): { readonly layout: PaneLayout; readonly at: PaneCellAt } {
  switch (target.kind) {
    case "column":
      return { layout: insertCell(layout, target, null), at: { column: target.index, row: 0 } };
    case "stack":
      return { layout: insertCell(layout, target, null), at: target.at };
    case "replace":
    case "shown":
      return { layout, at: target.at };
  }
}

/**
 * The layout after the drop. Taking the main chat's place is not a layout change: the route moves
 * to the dragged chat (`navigateTo`), and the chat that was main is no longer shown.
 */
export function applyPaneDrop(
  layout: PaneLayout,
  target: PaneDropTarget,
  threadRef: ScopedThreadRef,
): { readonly layout: PaneLayout; readonly navigateTo: ScopedThreadRef | null } {
  switch (target.kind) {
    case "column":
    case "stack":
      return { layout: insertCell(layout, target, threadRef), navigateTo: null };
    case "replace":
      return layout.columns[target.at.column]?.[target.at.row] === MAIN_CELL
        ? { layout, navigateTo: threadRef }
        : { layout: setPane(layout, target.at, threadRef), navigateTo: null };
    case "shown":
      return { layout, navigateTo: null };
  }
}

/**
 * The sideways scroll that brings a cell into view with the least movement: unchanged when the
 * cell is in view already. `cellLeft` and `cellRight` are measured from the start of the row.
 */
export function scrollLeftToShow(input: {
  readonly scrollLeft: number;
  readonly viewWidth: number;
  readonly cellLeft: number;
  readonly cellRight: number;
}): number {
  const { scrollLeft, viewWidth, cellLeft, cellRight } = input;
  if (cellLeft < scrollLeft) return cellLeft;
  // A cell wider than the view shows from its left edge.
  if (cellRight > scrollLeft + viewWidth) return Math.min(cellLeft, cellRight - viewWidth);
  return scrollLeft;
}
