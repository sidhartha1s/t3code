import { T } from "gt-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";

import { usePaneLayoutStore } from "../../paneLayoutStore";

/**
 * Splits the main area into the layout's cells. `children` is the route's thread view and takes
 * the first cell; with a single cell it is returned as it is, so nothing wraps it.
 */
export function PaneGridHost(props: { children: ReactNode; background?: boolean }) {
  const layout = usePaneLayoutStore((state) => state.layout);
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
      {layout.panes.map((_pane, index) => (
        <section
          // oxlint-disable-next-line react/no-array-index-key -- a cell is its position in the grid
          key={index}
          data-testid="pane-grid-cell"
          className="flex min-h-0 min-w-0 items-center justify-center bg-background text-sm text-muted-foreground max-md:hidden"
          inert={props.background}
        >
          <T>Empty pane</T>
        </section>
      ))}
    </div>
  );
}
