import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useLayoutEffect, useRef, type ReactNode } from "react";

import { cn } from "~/lib/utils";

import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useRightPanelSheetLayout } from "../../hooks/useRightPanelSheetLayout";
import { isSplit, MAIN_CELL } from "../../paneLayout.logic";
import { openThreadInPane, usePaneLayoutStore } from "../../paneLayoutStore";
import { selectThreadRightPanelState, useRightPanelStore } from "../../rightPanelStore";
import { buildThreadRouteParams } from "../../threadRoutes";
import { GridThreadPane } from "./GridThreadPane";
import { PANE_ROW_PROPS, paneCellProps } from "./paneDrop";
import { PaneDropPreview } from "./PaneDropPreview";
import { PaneEmptyCell } from "./PaneEmptyCell";
import { PANE_GRID_CLASS, paneGrid } from "./paneGrid.logic";
import { usePaneDrops } from "./usePaneDrops";
import { useWindowControlsInset } from "./useWindowControlsInset";

/** Draws no box, so the element's children are laid out as its parent's. */
const UNBOXED = { display: "contents" } as const;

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
  const showAsMain = (threadRef: ScopedThreadRef) =>
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(threadRef) });
  const hostRef = useRef<HTMLDivElement | null>(null);
  const layout = usePaneLayoutStore((state) => state.layout);
  const closePane = usePaneLayoutStore((state) => state.closePane);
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
  usePaneDrops(hostRef, layout, showAsMain);
  // Under this width the panes are hidden and only the main chat shows, so nothing drops on them.
  const panesShown = useMediaQuery("md");
  const cellProps = panesShown ? paneCellProps : () => ({});
  const main = grid.cells.find((entry) => entry.cell === MAIN_CELL);

  return (
    <div
      ref={hostRef}
      {...PANE_ROW_PROPS}
      data-testid={split ? "pane-grid" : undefined}
      className={
        split
          ? cn(PANE_GRID_CLASS, "relative h-svh min-w-0 flex-1 bg-border max-md:block md:h-dvh")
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
        {...(main ? cellProps(main.at) : {})}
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
            {...cellProps(at)}
            className="flex min-h-0 min-w-0 flex-col bg-background max-md:hidden"
            style={{ gridColumn, gridRow }}
            inert={props.background}
          >
            {cell === null ? (
              <PaneEmptyCell
                mainRef={props.mainRef}
                onPick={(threadRef) => openThreadInPane(threadRef, at)}
                topRow={at.row === 0}
                onClose={() => closePane(at)}
              />
            ) : (
              <GridThreadPane
                threadRef={cell}
                mainRef={props.mainRef}
                topRow={at.row === 0}
                onClose={() => closePane(at)}
                onMakeMain={() => showAsMain(cell)}
              />
            )}
          </section>
        ),
      )}
      <PaneDropPreview mainPanelOpen={mainPanelOpen} />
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
