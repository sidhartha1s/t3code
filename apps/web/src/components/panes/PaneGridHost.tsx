import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useLayoutEffect, useRef, type ReactNode } from "react";

import { cn } from "~/lib/utils";

import { useRightPanelSheetLayout } from "../../hooks/useRightPanelSheetLayout";
import { isSplit, MAIN_CELL, type PaneCellAt } from "../../paneLayout.logic";
import { openThreadInPane, usePaneLayoutStore } from "../../paneLayoutStore";
import { selectThreadRightPanelState, useRightPanelStore } from "../../rightPanelStore";
import { buildThreadRouteParams } from "../../threadRoutes";
import { GridThreadPane } from "./GridThreadPane";
import { PaneEmptyCell } from "./PaneEmptyCell";
import { paneGrid } from "./paneGrid.logic";
import { useWindowControlsInset } from "./useWindowControlsInset";

/** Draws no box, so the element's children are laid out as its parent's. */
const UNBOXED = { display: "contents" } as const;

/** Marks a cell's element with its place, for the code that measures cells. */
function paneCellProps(at: PaneCellAt) {
  return { "data-pane-cell": `${at.column}:${at.row}` } as const;
}

/**
 * Lays the main area out as the layout's columns; the row scrolls sideways when they stop fitting.
 * `children`, the route's thread view, is always the grid's first child and is placed by CSS, so
 * it is not remounted when its cell moves. Single keeps both wrappers as `contents`: no box.
 */
export function PaneGridHost(props: {
  children: ReactNode;
  /** The thread the route shows. */
  mainRef: ScopedThreadRef | null;
  background?: boolean;
}) {
  const navigate = useNavigate();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const layout = usePaneLayoutStore((state) => state.layout);
  const clearPane = usePaneLayoutStore((state) => state.clearPane);
  const showMain = usePaneLayoutStore((state) => state.showMain);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a chat the route takes from a pane trades places with the main chat, before the cell paints it twice
  useLayoutEffect(() => {
    showMain(props.mainRef);
  }, [props.mainRef, showMain]);

  // The right panel is drawn inside the main chat's cell, unless the window is narrow enough
  // that it opens as a sheet over it.
  const panelIsSheet = useRightPanelSheetLayout();
  const mainPanelOpen =
    useRightPanelStore(
      (state) => selectThreadRightPanelState(state.byThreadKey, props.mainRef).isOpen,
    ) && !panelIsSheet;
  const split = isSplit(layout);
  const grid = paneGrid(layout, mainPanelOpen);
  useWindowControlsInset(hostRef, split, layout, mainPanelOpen);
  const main = grid.cells.find((entry) => entry.cell === MAIN_CELL);

  return (
    <div
      ref={hostRef}
      data-testid={split ? "pane-grid" : undefined}
      className={
        split
          ? "grid h-svh min-w-0 flex-1 gap-px overflow-x-auto overflow-y-hidden bg-border max-md:block md:h-dvh"
          : undefined
      }
      style={
        split
          ? {
              gridTemplateColumns: grid.gridTemplateColumns,
              gridTemplateRows: grid.gridTemplateRows,
            }
          : UNBOXED
      }
    >
      {/* The thread view is as tall as the window and pins its controls to the window's corner;
          in a split both follow the cell. */}
      <div
        data-testid={split ? "pane-grid-main" : undefined}
        {...(main ? paneCellProps(main.at) : {})}
        className={cn(split && "flex min-h-0 min-w-0 [contain:layout] *:h-full! max-md:h-full")}
        style={split && main ? { gridColumn: main.gridColumn, gridRow: main.gridRow } : UNBOXED}
      >
        {props.children}
      </div>
      {grid.cells.map(({ at, cell, gridColumn, gridRow }) =>
        cell === MAIN_CELL ? null : (
          <section
            key={cell === null ? `empty:${at.column}:${at.row}` : scopedThreadKey(cell)}
            data-testid="pane-grid-cell"
            {...paneCellProps(at)}
            className="flex min-h-0 min-w-0 flex-col bg-background max-md:hidden"
            style={{ gridColumn, gridRow }}
            inert={props.background}
          >
            {cell === null ? (
              <PaneEmptyCell
                mainRef={props.mainRef}
                onPick={(threadRef) => openThreadInPane(threadRef, at)}
              />
            ) : (
              <GridThreadPane
                threadRef={cell}
                mainRef={props.mainRef}
                topRow={at.row === 0}
                onClose={() => clearPane(at)}
                onMakeMain={() =>
                  void navigate({
                    to: "/$environmentId/$threadId",
                    params: buildThreadRouteParams(cell),
                  })
                }
              />
            )}
          </section>
        ),
      )}
      {split ? (
        // As wide as the room the desktop window keeps for its own buttons.
        <span
          aria-hidden
          data-window-controls-probe
          className="pointer-events-none invisible absolute h-0 w-(--workspace-native-controls-inset)"
        />
      ) : null}
    </div>
  );
}
