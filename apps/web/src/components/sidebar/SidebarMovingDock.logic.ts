import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentLookup } from "@t3tools/client-runtime/state/thread-list";
import { toSortableTimestamp } from "@t3tools/client-runtime/state/thread-sort";

import { resolveWorkingStartedAt, selectListedThreads, threadIsMoving } from "../Sidebar.logic";

/**
 * Every listed thread across projects that is at work, longest-running first. Threads still
 * getting a run started have no start time yet and follow.
 */
export function selectMovingThreads<T extends EnvironmentThreadShell>(input: {
  readonly threads: readonly T[];
  readonly now: string;
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly environments: EnvironmentLookup;
}): T[] {
  const startedAt = new Map<T, number>();
  return selectListedThreads(input, (thread) => {
    if (!threadIsMoving(thread)) return false;
    startedAt.set(
      thread,
      toSortableTimestamp(resolveWorkingStartedAt(thread) ?? undefined) ?? Number.MAX_VALUE,
    );
    return true;
  }).sort(
    (left, right) =>
      startedAt.get(left)! - startedAt.get(right)! ||
      left.id.localeCompare(right.id) ||
      left.environmentId.localeCompare(right.environmentId),
  );
}
