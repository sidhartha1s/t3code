import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { ScopedThreadRef } from "@t3tools/contracts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { msg } from "gt-react";

/** The cell of the thread the route shows. A layout has exactly one. */
export const MAIN_CELL = "main";

/** What a cell holds: the main chat, a chat in a pane, or nothing yet. */
const PaneCell = Schema.Union([Schema.Literal(MAIN_CELL), Schema.Null, ScopedThreadRef]);
export type PaneCell = typeof PaneCell.Type;

/**
 * How the window is split: columns side by side, each a stack of cells from the top. There is no
 * limit on columns; the row scrolls sideways once they stop fitting.
 */
export const PaneLayout = Schema.Struct({ columns: Schema.Array(Schema.Array(PaneCell)) });
export type PaneLayout = typeof PaneLayout.Type;

/** A cell's place: its column from the left and its row from the top of that column. */
export interface PaneCellAt {
  readonly column: number;
  readonly row: number;
}

export interface PaneShape {
  readonly cols: number;
  readonly rows: number;
  /** `msg()` text, resolved where it renders. */
  readonly label: string;
}

/** The shapes the Layout menu offers, as shortcuts into the columns. A new shape is one more row. */
export const PANE_SHAPES: ReadonlyArray<PaneShape> = [
  { cols: 1, rows: 1, label: msg("Single") },
  { cols: 2, rows: 1, label: msg("2 columns") },
  { cols: 1, rows: 2, label: msg("2 rows") },
  { cols: 2, rows: 2, label: msg("2x2") },
];

export const SINGLE_PANE_LAYOUT: PaneLayout = { columns: [[MAIN_CELL]] };

/** Whether the window shows more than the main chat. */
export function isSplit(layout: PaneLayout): boolean {
  return layout.columns.length > 1 || layout.columns.some((column) => column.length > 1);
}

export function isShape(layout: PaneLayout, shape: Pick<PaneShape, "cols" | "rows">): boolean {
  return (
    layout.columns.length === shape.cols &&
    layout.columns.every((column) => column.length === shape.rows)
  );
}

/** Every cell with its place, a row at a time: the top of each column, then the cells under them. */
function cellsInReadingOrder(
  layout: PaneLayout,
): ReadonlyArray<{ at: PaneCellAt; cell: PaneCell }> {
  const depth = Math.max(...layout.columns.map((column) => column.length));
  return Array.from({ length: depth }, (_, row) =>
    layout.columns.flatMap((cells, column) => {
      const cell = cells[row];
      return cell === undefined ? [] : [{ at: { column, row }, cell }];
    }),
  ).flat();
}

/**
 * Reshapes the window into `cols` columns of `rows` cells, filled in reading order. Growing adds
 * empty cells; shrinking keeps open chats ahead of empty cells, and never closes the main chat.
 */
export function applyShape(
  layout: PaneLayout,
  shape: Pick<PaneShape, "cols" | "rows">,
): PaneLayout {
  const count = shape.cols * shape.rows;
  const cells = cellsInReadingOrder(layout).map((entry) => entry.cell);
  const kept = (cells.length > count ? cells.filter((cell) => cell !== null) : cells).slice(
    0,
    count,
  );
  if (!kept.includes(MAIN_CELL)) kept[count - 1] = MAIN_CELL;
  return {
    columns: Array.from({ length: shape.cols }, (_, column) =>
      Array.from({ length: shape.rows }, (_, row) => kept[row * shape.cols + column] ?? null),
    ),
  };
}

function isThread(cell: PaneCell, key: string): boolean {
  return cell !== null && cell !== MAIN_CELL && scopedThreadKey(cell) === key;
}

/** Where a pane shows the thread, or null when no pane does. */
export function paneOf(layout: PaneLayout, threadRef: ScopedThreadRef): PaneCellAt | null {
  const key = scopedThreadKey(threadRef);
  return cellsInReadingOrder(layout).find((entry) => isThread(entry.cell, key))?.at ?? null;
}

/** Where a thread shows: the main cell for the route's thread, its pane, or null for neither. */
export function cellOf(
  layout: PaneLayout,
  threadRef: ScopedThreadRef,
  mainRef: ScopedThreadRef | null,
): PaneCellAt | null {
  if (mainRef === null || scopedThreadKey(mainRef) !== scopedThreadKey(threadRef)) {
    return paneOf(layout, threadRef);
  }
  return cellsInReadingOrder(layout).find((entry) => entry.cell === MAIN_CELL)?.at ?? null;
}

/** Whether a thread already has a cell: the route's thread has the main one, the rest are panes. */
export function isOnScreen(
  layout: PaneLayout,
  threadRef: ScopedThreadRef,
  mainRef: ScopedThreadRef | null,
): boolean {
  return cellOf(layout, threadRef, mainRef) !== null;
}

function replaceCell(layout: PaneLayout, at: PaneCellAt, next: PaneCell): PaneLayout {
  return {
    columns: layout.columns.map((cells, column) =>
      column === at.column ? cells.map((cell, row) => (row === at.row ? next : cell)) : cells,
    ),
  };
}

/** The first cell without a chat, in reading order. */
function firstEmptyCell(layout: PaneLayout): PaneCellAt | null {
  return cellsInReadingOrder(layout).find((entry) => entry.cell === null)?.at ?? null;
}

/**
 * Puts a thread in a pane, replacing the chat there. The layout comes back unchanged for a place
 * with no pane (outside the columns, or the main chat's cell) and for a thread another pane
 * already shows, so no chat is drawn twice.
 */
export function setPane(
  layout: PaneLayout,
  at: PaneCellAt,
  threadRef: ScopedThreadRef,
): PaneLayout {
  const cell = layout.columns[at.column]?.[at.row];
  if (cell === undefined || cell === MAIN_CELL) return layout;
  if (paneOf(layout, threadRef) !== null) return layout;
  return replaceCell(layout, at, threadRef);
}

/**
 * Opens a thread from outside the panes, as the sidebar's "Open in pane" does: in the first empty
 * cell, or with none in a new column at the right end. Unchanged for a thread on screen already.
 */
export function openInPane(
  layout: PaneLayout,
  threadRef: ScopedThreadRef,
  mainRef: ScopedThreadRef | null,
): PaneLayout {
  if (isOnScreen(layout, threadRef, mainRef)) return layout;
  const empty = firstEmptyCell(layout);
  return empty === null
    ? { columns: [...layout.columns, [threadRef]] }
    : replaceCell(layout, empty, threadRef);
}

/**
 * The layout once the route's thread changes from `previousMain` to `nextMain`. A new main chat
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
  if (previousMain !== null && scopedThreadKey(previousMain) === scopedThreadKey(nextMain)) {
    return layout;
  }
  const at = paneOf(layout, nextMain);
  if (at === null) return layout;
  const replacement =
    previousMain !== null && paneOf(layout, previousMain) === null ? previousMain : null;
  return replaceCell(layout, at, replacement);
}

function removeCell(layout: PaneLayout, at: PaneCellAt): PaneLayout {
  return {
    columns: layout.columns
      .map((cells, column) => (column === at.column ? cells.toSpliced(at.row, 1) : cells))
      .filter((cells) => cells.length > 0),
  };
}

/**
 * Closes a pane: the cells under it move up, and a column left without cells goes, so the others
 * take its space. The main chat's cell closes through `closeMainPane`.
 */
export function closePane(layout: PaneLayout, at: PaneCellAt): PaneLayout {
  const cell = layout.columns[at.column]?.[at.row];
  return cell === undefined || cell === MAIN_CELL ? layout : removeCell(layout, at);
}

/**
 * Closes the main chat's pane. The window always has a main chat, so the next chat in reading
 * order (the one before, for the last) becomes it where it sits, and the cell the main chat had
 * goes. `navigateTo` is that chat, for the route. Null when no other chat is open.
 */
export function closeMainPane(
  layout: PaneLayout,
): { readonly layout: PaneLayout; readonly navigateTo: ScopedThreadRef } | null {
  const cells = cellsInReadingOrder(layout);
  const mainIndex = cells.findIndex((entry) => entry.cell === MAIN_CELL);
  const main = cells[mainIndex];
  const next = [...cells.slice(mainIndex + 1), ...cells.slice(0, mainIndex).toReversed()].find(
    (entry) => entry.cell !== null,
  );
  if (!main || !next || next.cell === null || next.cell === MAIN_CELL) return null;
  return {
    layout: removeCell(replaceCell(layout, next.at, MAIN_CELL), main.at),
    navigateTo: next.cell,
  };
}

/** Holds what a layout must: one main chat, no column without cells, no chat in two panes. */
function isSound(layout: PaneLayout): boolean {
  const cells = layout.columns.flat();
  const threads = cells.flatMap((cell) =>
    cell === null || cell === MAIN_CELL ? [] : [scopedThreadKey(cell)],
  );
  return (
    cells.filter((cell) => cell === MAIN_CELL).length === 1 &&
    layout.columns.every((column) => column.length > 0) &&
    new Set(threads).size === threads.length
  );
}

/** The layout as stored before columns: a grid whose first cell was the main chat. */
const GridPaneLayout = Schema.Struct({
  cols: Schema.Number,
  rows: Schema.Number,
  panes: Schema.Array(Schema.NullOr(ScopedThreadRef)),
});

const decodeStoredLayout = Schema.decodeUnknownOption(PaneLayout);
const decodeStoredGridLayout = Schema.decodeUnknownOption(GridPaneLayout);

/**
 * A stored layout: columns as they were, or an older grid turned into columns with every chat in
 * the cell it had. Single when it is missing or malformed.
 */
export function decodePaneLayout(stored: unknown): PaneLayout {
  const grid = Option.getOrNull(decodeStoredGridLayout(stored));
  const layout =
    grid !== null &&
    PANE_SHAPES.some((shape) => shape.cols === grid.cols && shape.rows === grid.rows)
      ? applyShape({ columns: [[MAIN_CELL, ...grid.panes]] }, grid)
      : Option.getOrNull(decodeStoredLayout(stored));
  return layout !== null && isSound(layout) ? layout : SINGLE_PANE_LAYOUT;
}
