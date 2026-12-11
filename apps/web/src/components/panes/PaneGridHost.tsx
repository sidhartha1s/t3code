import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useLayoutEffect, type ReactNode } from "react";

import { cn } from "~/lib/utils";

import { openThreadInPane, usePaneLayoutStore } from "../../paneLayoutStore";
import { buildThreadRouteParams } from "../../threadRoutes";
import { GridThreadPane } from "./GridThreadPane";
import { PaneEmptyCell } from "./PaneEmptyCell";

/**
 * Splits the main area into the layout's cells. `children` is the route's thread view and takes
 * the first cell; with a single cell it is returned as it is, so nothing wraps it.
 */
export function PaneGridHost(props: {
  children: ReactNode;
  /** The thread the route shows. */
  mainRef: ScopedThreadRef | null;
  background?: boolean;
}) {
  const navigate = useNavigate();
  const layout = usePaneLayoutStore((state) => state.layout);
  const clearPane = usePaneLayoutStore((state) => state.clearPane);
  const showMain = usePaneLayoutStore((state) => state.showMain);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a chat the route takes from a pane trades places with the main chat, before the cell paints it twice
  useLayoutEffect(() => {
    showMain(props.mainRef);
  }, [props.mainRef, showMain]);

  if (layout.panes.length === 0) return props.children;
  return (
    <div
      data-testid="pane-grid"
      className="grid h-svh min-w-0 flex-1 gap-px bg-border max-md:block md:h-dvh"
      style={{
        gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
      }}
    >
      {/* The thread view is as tall as the window and pins its controls to the window's corner;
          here both follow the cell. */}
      <div
        data-testid="pane-grid-main"
        className={cn(
          "flex min-h-0 min-w-0 [contain:layout] *:h-full! max-md:h-full",
          // Beside another column the cell is clear of the desktop window's own buttons.
          layout.cols > 1 &&
            "md:[--workspace-controls-right:0.75rem] md:[--workspace-native-controls-inset:0px]",
        )}
      >
        {props.children}
      </div>
      {layout.panes.map((pane, index) => {
        const cell = index + 1;
        return (
          <section
            // oxlint-disable-next-line react/no-array-index-key -- a cell is its position in the grid
            key={index}
            data-testid="pane-grid-cell"
            className="flex min-h-0 min-w-0 flex-col bg-background max-md:hidden"
            inert={props.background}
          >
            {pane === null ? (
              <PaneEmptyCell
                mainRef={props.mainRef}
                onPick={(threadRef) => openThreadInPane(threadRef, cell)}
              />
            ) : (
              <GridThreadPane
                key={scopedThreadKey(pane)}
                threadRef={pane}
                mainRef={props.mainRef}
                place={{
                  topRow: cell < layout.cols,
                  topRightCorner: cell === layout.cols - 1,
                }}
                onClose={() => clearPane(index)}
                onMakeMain={() =>
                  void navigate({
                    to: "/$environmentId/$threadId",
                    params: buildThreadRouteParams(pane),
                  })
                }
              />
            )}
          </section>
        );
      })}
    </div>
  );
}
