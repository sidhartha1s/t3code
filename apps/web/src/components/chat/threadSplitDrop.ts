import { parseScopedThreadKey, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { ScopedThreadRef } from "@t3tools/contracts";

import { canOpenThreadInPanel, isThreadOpenBeside, openThreadBeside } from "../../lib/sideChatPane";
import { resolveThreadSplitDrop } from "./threadSplitDrop.logic";

const SPLIT_TARGET_ATTRIBUTE = "data-thread-split-drop";

/** Marks a main chat's body as a place a dragged thread can drop to open beside it. */
export function threadSplitDropTargetProps(threadRef: ScopedThreadRef) {
  return { [SPLIT_TARGET_ATTRIBUTE]: scopedThreadKey(threadRef) } as const;
}

/** The main chat under `point` whose panel would open the dragged thread, or null. */
function findThreadSplitDrop(
  point: { x: number; y: number },
  threads: ReadonlyArray<ScopedThreadRef>,
) {
  const target = document
    .elementFromPoint(point.x, point.y)
    ?.closest<HTMLElement>(`[${SPLIT_TARGET_ATTRIBUTE}]`);
  const mainRef = parseScopedThreadKey(target?.getAttribute(SPLIT_TARGET_ATTRIBUTE) ?? "");
  const dragged = threads[0];
  if (!target || !mainRef || !dragged) return null;
  const side = resolveThreadSplitDrop({
    point,
    area: target.getBoundingClientRect(),
    draggedCount: threads.length,
    canOpenBeside: canOpenThreadInPanel(dragged, mainRef),
    alreadyBeside: isThreadOpenBeside(dragged, mainRef),
  });
  return side === null ? null : { mainRef, dragged };
}

/** The key of the main chat that would open the dragged thread beside it, to show its zone. */
export function threadSplitDropKey(
  point: { x: number; y: number },
  threads: ReadonlyArray<ScopedThreadRef>,
): string | null {
  const drop = findThreadSplitDrop(point, threads);
  return drop === null ? null : scopedThreadKey(drop.mainRef);
}

/** Opens the dragged thread beside the chat under `point`; false when nothing opened. */
export function dropThreadSplit(
  point: { x: number; y: number },
  threads: ReadonlyArray<ScopedThreadRef>,
): boolean {
  const drop = findThreadSplitDrop(point, threads);
  if (drop === null) return false;
  openThreadBeside(drop.dragged, drop.mainRef);
  return true;
}
