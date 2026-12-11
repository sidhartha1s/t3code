import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";

import type { PaneCellAt } from "../../paneLayout.logic";
import { usePaneLayoutStore } from "../../paneLayoutStore";
import {
  canStack,
  clampIntoBox,
  resolvePaneDropTarget,
  resolvePaneDropZone,
  type PaneDropTarget,
} from "./paneDrop.logic";

const CELL_ATTRIBUTE = "data-pane-cell";
const ROW_ATTRIBUTE = "data-pane-row";
export const PANE_DROP_EVENT = "t3-pane-drop";

/** Marks a cell's element with its place, for the code that measures cells. */
export function paneCellProps(at: PaneCellAt) {
  return { [CELL_ATTRIBUTE]: `${at.column}:${at.row}` } as const;
}

export function paneCellSelector(at: PaneCellAt): string {
  return `[${CELL_ATTRIBUTE}="${at.column}:${at.row}"]`;
}

/** Marks the element that holds the cells. */
export const PANE_ROW_PROPS = { [ROW_ATTRIBUTE]: "true" } as const;

/** What the grid host hears when a dragged chat is released over a pane. */
export interface PaneDropDetail {
  readonly target: PaneDropTarget;
  readonly threadRef: ScopedThreadRef;
}

/** A dragged chat over a pane: what releasing would do, and the row it would do it in. */
export interface PaneDropHover {
  readonly target: PaneDropTarget;
  /** The element that holds the cells. */
  readonly host: HTMLElement;
  /** The box the row of columns has, or would have once Single splits. */
  readonly area: { left: number; top: number; width: number; height: number };
  readonly scrollLeft: number;
}

/** An element's box. Single's wrappers draw none of their own, so theirs is their content's. */
function boxOf(element: Element): DOMRect {
  const box = element.getBoundingClientRect();
  const content = element.firstElementChild;
  return box.width === 0 && box.height === 0 && content ? boxOf(content) : box;
}

/** The cell under `point`, with the point moved into it when it is on the row but on no cell. */
function findCell(point: { x: number; y: number }) {
  const under = document.elementFromPoint(point.x, point.y);
  const cells = under?.matches(`[${ROW_ATTRIBUTE}]`)
    ? [...under.querySelectorAll<HTMLElement>(`:scope > [${CELL_ATTRIBUTE}]`)]
    : [under?.closest<HTMLElement>(`[${CELL_ATTRIBUTE}]`)];
  return cells
    .flatMap((cell) => (cell ? [{ cell, point: clampIntoBox(point, boxOf(cell)) }] : []))
    .toSorted((a, b) => a.point.distance - b.point.distance)[0];
}

/**
 * What releasing the dragged threads at `point` would do, or null over no pane. One thread at a
 * time opens in a pane. `composerSelector` finds the pane's composer, which takes a drop itself.
 */
export function findPaneDrop(
  pointer: { x: number; y: number },
  threads: ReadonlyArray<ScopedThreadRef>,
  composerSelector: string,
): PaneDropHover | null {
  const { cell, point } = findCell(pointer) ?? {};
  const host = cell?.parentElement;
  const [column, row] = (cell?.getAttribute(CELL_ATTRIBUTE) ?? "").split(":").map(Number);
  const threadRef = threads[0];
  if (!cell || !point || !host || threads.length !== 1 || !threadRef) return null;
  if (column === undefined || row === undefined) return null;
  const { layout, main } = usePaneLayoutStore.getState();
  const area = boxOf(host);
  const zone = resolvePaneDropZone({
    point,
    pane: boxOf(cell),
    composerTop: cell.querySelector(composerSelector)?.getBoundingClientRect().top ?? null,
    stackable: canStack(area.height, layout.columns[column]?.length ?? 1),
  });
  if (zone === null) return null;
  return {
    target: resolvePaneDropTarget({ layout, mainRef: main, threadRef, at: { column, row }, zone }),
    host,
    area: { left: area.left, top: area.top, width: area.width, height: area.height },
    scrollLeft: host.scrollLeft,
  };
}

/** Releases the dragged threads at `point`: the grid host does what the preview showed. */
export function dropOnPane(
  point: { x: number; y: number },
  threads: ReadonlyArray<ScopedThreadRef>,
  composerSelector: string,
): boolean {
  const hover = findPaneDrop(point, threads, composerSelector);
  const dragged = threads[0];
  if (hover === null || !dragged) return false;
  // A dragged row carries more than the reference, and the layout keeps the reference alone.
  const threadRef = scopeThreadRef(dragged.environmentId, dragged.threadId);
  const detail: PaneDropDetail = { target: hover.target, threadRef };
  hover.host.dispatchEvent(new CustomEvent(PANE_DROP_EVENT, { detail }));
  return true;
}
