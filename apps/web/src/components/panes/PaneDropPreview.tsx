import { T } from "gt-react";
import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { cn } from "~/lib/utils";

import { usePaneLayoutStore } from "../../paneLayoutStore";
import { usePaneDropHover } from "../chat/threadContextDrag";
import { previewPaneDrop, scrollLeftToShow } from "./paneDrop.logic";
import { PANE_GRID_CLASS, paneGrid } from "./paneGrid.logic";

/**
 * While a chat is dragged over a pane, marks the place and size it takes on release. It is the
 * window after the drop, laid out by the grid's own rules over the row of columns and scrolled
 * as the row will be, with only the dragged chat's cell drawn.
 */
export function PaneDropPreview(props: { mainPanelOpen: boolean }) {
  const hover = usePaneDropHover();
  const layout = usePaneLayoutStore((state) => state.layout);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const markRef = useRef<HTMLDivElement | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scrolls the copy of the row to where the row itself will be after the drop, once the copy is laid out
  useLayoutEffect(() => {
    const grid = gridRef.current;
    const mark = markRef.current;
    if (!grid || !mark || hover === null) return;
    grid.scrollLeft = hover.scrollLeft;
    grid.scrollLeft = scrollLeftToShow({
      scrollLeft: grid.scrollLeft,
      viewWidth: grid.clientWidth,
      cellLeft: mark.offsetLeft,
      cellRight: mark.offsetLeft + mark.offsetWidth,
    });
  }, [hover]);

  if (hover === null) return null;
  const preview = previewPaneDrop(layout, hover.target);
  const grid = paneGrid(preview.layout, props.mainPanelOpen);
  const cell = grid.cells.find(
    ({ at }) => at.column === preview.at.column && at.row === preview.at.row,
  );
  if (!cell) return null;
  const { kind } = hover.target;
  return createPortal(
    <div
      ref={gridRef}
      className={cn(PANE_GRID_CLASS, "pointer-events-none invisible fixed z-50")}
      style={{
        ...hover.area,
        gridTemplateColumns: grid.gridTemplateColumns,
        gridTemplateRows: grid.gridTemplateRows,
      }}
    >
      <div
        ref={markRef}
        role="status"
        data-pane-drop-preview={kind}
        className={cn(
          "visible flex min-h-0 min-w-0 items-center justify-center rounded-xl border-2 border-dashed",
          kind === "shown"
            ? "border-muted-foreground/60 bg-muted/40"
            : "border-primary/70 bg-primary/15",
        )}
        style={{ gridColumn: cell.gridColumn, gridRow: cell.gridRow }}
      >
        <span className="rounded-full border border-primary/25 bg-background/95 px-4 py-2 text-sm font-medium text-foreground shadow-lg">
          {kind === "column" ? (
            <T>New column</T>
          ) : kind === "stack" ? (
            <T>Stack here</T>
          ) : kind === "replace" ? (
            <T>Show here</T>
          ) : (
            <T>Already open here</T>
          )}
        </span>
      </div>
    </div>,
    document.body,
  );
}
