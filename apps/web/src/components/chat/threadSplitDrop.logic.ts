/** The side of the chat a dropped thread lands on. The app has one beside slot: the right panel. */
export type ThreadSplitSide = "right";

/**
 * Where a thread dragged over the chat would open, or null when releasing there does nothing.
 * Only the right half opens a thread beside; one thread at a time, and never the main thread or
 * the one already showing beside it. A group heading that lists a single thread counts as that
 * thread.
 */
export function resolveThreadSplitDrop(input: {
  readonly point: { readonly x: number; readonly y: number };
  readonly area: {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
  };
  readonly draggedCount: number;
  /** The dragged thread can show in the main thread's panel (`canOpenThreadInPanel`). */
  readonly canOpenBeside: boolean;
  readonly alreadyBeside: boolean;
}): ThreadSplitSide | null {
  const { point, area } = input;
  if (input.draggedCount !== 1 || !input.canOpenBeside || input.alreadyBeside) return null;
  if (point.y < area.top || point.y > area.bottom || point.x > area.right) return null;
  return point.x >= (area.left + area.right) / 2 ? "right" : null;
}
