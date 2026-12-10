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

const decodeStoredLayout = Schema.decodeUnknownOption(PaneLayout);

/** A stored layout, or Single when it is missing, malformed or a shape the menu no longer offers. */
export function decodePaneLayout(stored: unknown): PaneLayout {
  const layout = Option.getOrNull(decodeStoredLayout(stored));
  if (layout === null || !PANE_SHAPES.some((shape) => isShape(layout, shape))) {
    return SINGLE_PANE_LAYOUT;
  }
  return applyShape(layout, layout);
}
