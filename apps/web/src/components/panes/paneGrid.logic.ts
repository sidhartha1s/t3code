import { MAIN_CELL, type PaneCell, type PaneCellAt, type PaneLayout } from "../../paneLayout.logic";

/** How the row of columns lays its cells out; the drop preview lays its copy out the same way. */
export const PANE_GRID_CLASS = "grid gap-px overflow-x-auto overflow-y-hidden";

/** The narrowest a column gets; past that the row scrolls sideways instead of squeezing chats. */
export const PANE_MIN_WIDTH_PX = 380;

export interface PaneGridCell {
  readonly at: PaneCellAt;
  readonly cell: PaneCell;
  /** CSS grid lines: `gridColumn` and `gridRow`. */
  readonly gridColumn: string;
  readonly gridRow: string;
}

/** A layout as one CSS grid, so a cell that moves keeps its element and a chat is not remounted. */
export interface PaneGrid {
  readonly gridTemplateColumns: string;
  readonly gridTemplateRows: string;
  /** Column by column, each from the top. */
  readonly cells: ReadonlyArray<PaneGridCell>;
}

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

/**
 * Columns share the width equally and never go under the minimum. The column of a main chat whose
 * right panel is open counts as two, since the panel takes its width from that chat. Every column
 * splits the height equally among its cells: the grid has enough row tracks for each column to
 * span them evenly.
 */
export function paneGrid(layout: PaneLayout, mainPanelOpen: boolean): PaneGrid {
  const tracks = layout.columns.reduce(
    (count, cells) => (count * cells.length) / greatestCommonDivisor(count, cells.length),
    1,
  );
  return {
    gridTemplateColumns: layout.columns
      .map((cells) => {
        const share = mainPanelOpen && cells.includes(MAIN_CELL) ? 2 : 1;
        return `minmax(${PANE_MIN_WIDTH_PX * share}px, ${share}fr)`;
      })
      .join(" "),
    gridTemplateRows: `repeat(${tracks}, minmax(0, 1fr))`,
    cells: layout.columns.flatMap((cells, column) => {
      const span = tracks / cells.length;
      return cells.map((cell, row) => ({
        at: { column, row },
        cell,
        gridColumn: `${column + 1}`,
        gridRow: `${row * span + 1} / span ${span}`,
      }));
    }),
  };
}

/**
 * How much of a title bar's right end lies under the desktop window's own buttons, which cover
 * the last `controlsWidth` px of the window's top edge. Any column can be scrolled there.
 */
export function windowControlsOverlap(input: {
  readonly cellRight: number;
  readonly windowRight: number;
  readonly controlsWidth: number;
}): number {
  const controlsLeft = input.windowRight - input.controlsWidth;
  return Math.max(0, Math.min(input.controlsWidth, input.cellRight - controlsLeft));
}
