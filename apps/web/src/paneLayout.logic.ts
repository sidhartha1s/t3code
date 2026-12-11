import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { ScopedThreadRef } from "@t3tools/contracts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { msg } from "gt-react";

/**
 * How the window is split. Cell 0 is the thread the route shows; `panes` are the cells after it
 * in reading order, each a thread or empty.
 */
export const PaneLayout = Schema.Struct({
  cols: Schema.Number,
  rows: Schema.Number,
  panes: Schema.Array(Schema.NullOr(ScopedThreadRef)),
});
export type PaneLayout = typeof PaneLayout.Type;

export interface PaneShape {
  readonly cols: number;
  readonly rows: number;
  /** `msg()` text, resolved where it renders. */
  readonly label: string;
}

/** The shapes the Layout menu offers. A new shape is one more row. */
export const PANE_SHAPES: ReadonlyArray<PaneShape> = [
  { cols: 1, rows: 1, label: msg("Single") },
  { cols: 2, rows: 1, label: msg("2 columns") },
  { cols: 1, rows: 2, label: msg("2 rows") },
  { cols: 2, rows: 2, label: msg("2x2") },
];

export const SINGLE_PANE_LAYOUT: PaneLayout = { cols: 1, rows: 1, panes: [] };

export function isShape(layout: PaneLayout, shape: Pick<PaneShape, "cols" | "rows">): boolean {
  return layout.cols === shape.cols && layout.rows === shape.rows;
}

/** Reshapes the window. Growing adds empty cells; shrinking keeps open chats ahead of empty cells. */
export function applyShape(
  layout: PaneLayout,
  shape: Pick<PaneShape, "cols" | "rows">,
): PaneLayout {
  const count = shape.cols * shape.rows - 1;
  const kept =
    layout.panes.length > count ? layout.panes.filter((pane) => pane !== null) : layout.panes;
  return {
    cols: shape.cols,
    rows: shape.rows,
    panes: Array.from({ length: count }, (_, index) => kept[index] ?? null),
  };
}

/** Whether a thread already has a cell: the route's thread has the first, the rest are panes. */
export function isOnScreen(
  layout: PaneLayout,
  threadRef: ScopedThreadRef,
  mainRef: ScopedThreadRef | null,
): boolean {
  const key = scopedThreadKey(threadRef);
  return [mainRef, ...layout.panes].some((ref) => ref !== null && scopedThreadKey(ref) === key);
}

/**
 * Puts a thread in a pane, replacing the chat there. The layout comes back unchanged for a cell
 * the shape lacks and for a thread another pane already shows, so no chat is drawn twice.
 */
export function setPane(layout: PaneLayout, index: number, threadRef: ScopedThreadRef): PaneLayout {
  if (index < 0 || index >= layout.panes.length || isOnScreen(layout, threadRef, null)) {
    return layout;
  }
  return { ...layout, panes: layout.panes.map((pane, at) => (at === index ? threadRef : pane)) };
}

/** Whether "Open in pane" has somewhere to put a thread: a pane is empty and the thread has no cell. */
export function canOpenInPane(
  layout: PaneLayout,
  threadRef: ScopedThreadRef,
  mainRef: ScopedThreadRef | null,
): boolean {
  return layout.panes.includes(null) && !isOnScreen(layout, threadRef, mainRef);
}

/**
 * The panes once the route's thread changes from `previousMain` to `nextMain`. A new main chat
 * that sits in a pane trades places with the chat it replaces, whatever moved the route: Make
 * main, Back, the sidebar, a shortcut. The pane empties when there is nothing to trade, or when
 * the chat that was main is in another pane already.
 */
export function followMainChat(
  layout: PaneLayout,
  previousMain: ScopedThreadRef | null,
  nextMain: ScopedThreadRef | null,
): PaneLayout {
  if (nextMain === null) return layout;
  const nextKey = scopedThreadKey(nextMain);
  if (previousMain !== null && scopedThreadKey(previousMain) === nextKey) return layout;
  const index = layout.panes.findIndex(
    (pane) => pane !== null && scopedThreadKey(pane) === nextKey,
  );
  if (index === -1) return layout;
  const replacement =
    previousMain !== null && !isOnScreen(layout, previousMain, null) ? previousMain : null;
  return { ...layout, panes: layout.panes.map((pane, at) => (at === index ? replacement : pane)) };
}

export function clearPane(layout: PaneLayout, index: number): PaneLayout {
  return { ...layout, panes: layout.panes.map((pane, at) => (at === index ? null : pane)) };
}

const decodeStoredLayout = Schema.decodeUnknownOption(PaneLayout);

/** A stored layout, or Single when it is missing, malformed or a shape the menu no longer offers. */
export function decodePaneLayout(stored: unknown): PaneLayout {
  const layout = Option.getOrNull(decodeStoredLayout(stored));
  if (layout === null || !PANE_SHAPES.some((shape) => isShape(layout, shape))) {
    return SINGLE_PANE_LAYOUT;
  }
  return applyShape(layout, layout);
}
