import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import {
  filterVisibleThreadListThreads,
  partitionThreadList,
  type EnvironmentLookup,
} from "@t3tools/client-runtime/state/thread-list";
import { toSortableTimestamp } from "@t3tools/client-runtime/state/thread-sort";

import { threadNeedsYou } from "../Sidebar.logic";

/** When the thread began waiting on the user, as near as its shell records it. */
function needsYouSince(
  thread: Pick<
    EnvironmentThreadShell,
    "pendingUserInputAt" | "latestRun" | "runtime" | "updatedAt"
  >,
): number {
  return (
    toSortableTimestamp(
      thread.pendingUserInputAt ??
        thread.latestRun?.completedAt ??
        thread.runtime?.updatedAt ??
        thread.updatedAt,
    ) ?? 0
  );
}

/**
 * Every listed thread across projects that needs the user: decisions and replies first, then
 * reviews, then unread results, oldest wait first within each. Settled and snoozed threads are
 * left out the way the sidebar shelves them.
 */
export function selectNeedsYouThreads<T extends EnvironmentThreadShell>(input: {
  readonly threads: readonly T[];
  readonly now: string;
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly environments: EnvironmentLookup;
  readonly lastVisitedAt: (thread: T) => string | undefined;
}): T[] {
  // Filter the whole list first: a moved thread's old copy hides only while its continuation lists.
  const rank = new Map<T, number>();
  const waiting = filterVisibleThreadListThreads(input.threads, {
    delegatedUnderParent: input.delegatedUnderParent,
  }).filter((thread) => {
    const urgency = threadNeedsYou({ ...thread, lastVisitedAt: input.lastVisitedAt(thread) });
    if (urgency !== null) rank.set(thread, urgency);
    return urgency !== null;
  });
  if (waiting.length === 0) return [];
  const { pinnedThreads, activeThreads, workingThreads } = partitionThreadList({
    threads: waiting,
    now: input.now,
    delegatedUnderParent: input.delegatedUnderParent,
    snoozeEnvironmentIds: input.environments,
    settlementEnvironmentIds: input.environments,
  });
  return [...pinnedThreads, ...activeThreads, ...workingThreads].sort(
    (left, right) =>
      rank.get(left)! - rank.get(right)! ||
      needsYouSince(left) - needsYouSince(right) ||
      left.id.localeCompare(right.id) ||
      left.environmentId.localeCompare(right.environmentId),
  );
}
