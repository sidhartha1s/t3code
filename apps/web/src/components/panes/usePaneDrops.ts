import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { type RefObject, useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";

import { MAIN_CELL, type PaneCellAt, type PaneLayout } from "../../paneLayout.logic";
import { usePaneLayoutStore } from "../../paneLayoutStore";
import { PANE_DROP_EVENT, paneCellSelector, type PaneDropDetail } from "./paneDrop";
import { applyPaneDrop, scrollLeftToShow } from "./paneDrop.logic";

/** Scrolls the row sideways until the cell at `at` is in view, as the drop preview showed it. */
function revealCell(host: HTMLElement, at: PaneCellAt) {
  const cell = host.querySelector<HTMLElement>(paneCellSelector(at));
  if (!cell) return;
  host.scrollLeft = scrollLeftToShow({
    scrollLeft: host.scrollLeft,
    viewWidth: host.clientWidth,
    cellLeft: cell.offsetLeft,
    cellRight: cell.offsetLeft + cell.offsetWidth,
  });
}

function paneCells(layout: PaneLayout): ReadonlyMap<string, PaneCellAt> {
  return new Map(
    layout.columns.flatMap((cells, column) =>
      cells.flatMap((cell, row) =>
        cell === null || cell === MAIN_CELL
          ? []
          : [[scopedThreadKey(cell), { column, row }] as const],
      ),
    ),
  );
}

/**
 * Does what a chat released over a pane asks for, and brings a chat that opens in a pane into
 * view wherever it was opened from. `onNavigate` shows a chat as the main chat.
 */
export function usePaneDrops(
  hostRef: RefObject<HTMLElement | null>,
  layout: PaneLayout,
  onNavigate: (threadRef: ScopedThreadRef) => void,
) {
  const drop = useEffectEvent(({ target, threadRef }: PaneDropDetail) => {
    const dropped = applyPaneDrop(usePaneLayoutStore.getState().layout, target, threadRef);
    usePaneLayoutStore.setState({ layout: dropped.layout });
    if (dropped.navigateTo !== null) onNavigate(dropped.navigateTo);
    // A chat that is on screen already may be scrolled out of view: releasing it shows where.
    if (target.kind === "shown" && hostRef.current) revealCell(hostRef.current, target.at);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes the row of columns to the drops the thread drag sends it
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const listener = (event: Event) => drop((event as CustomEvent<PaneDropDetail>).detail);
    host.addEventListener(PANE_DROP_EVENT, listener);
    return () => host.removeEventListener(PANE_DROP_EVENT, listener);
  }, [hostRef]);

  const shownCells = useRef<ReadonlyMap<string, PaneCellAt> | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- scrolls a newly opened pane into view once its cell is laid out
  useLayoutEffect(() => {
    const cells = paneCells(layout);
    const previous = shownCells.current;
    shownCells.current = cells;
    // Nothing is new on the first layout: a reload brings the panes back where they were.
    if (previous === null || !hostRef.current) return;
    for (const [key, at] of cells) {
      if (!previous.has(key)) return revealCell(hostRef.current, at);
    }
  }, [hostRef, layout]);
}
