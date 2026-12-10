import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentLookup } from "@t3tools/client-runtime/state/thread-list";
import { toSortableTimestamp } from "@t3tools/client-runtime/state/thread-sort";

import { resolveThreadLastVisitedAt, selectListedThreads, threadNeedsYou } from "../Sidebar.logic";

/** When the user last saw a thread, from the server or, on older servers, this client's record. */
export function needsYouLastVisitedAt(
  localLastVisitedAtById: Readonly<Record<string, string>>,
): (
  thread: Pick<EnvironmentThreadShell, "environmentId" | "id" | "lastVisitedAt">,
) => string | undefined {
  return (thread) =>
    resolveThreadLastVisitedAt(
      thread.lastVisitedAt,
      localLastVisitedAtById[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
    );
}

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
 * reviews, then unread results, oldest wait first within each.
 */
export function selectNeedsYouThreads<T extends EnvironmentThreadShell>(input: {
  readonly threads: readonly T[];
  readonly now: string;
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly environments: EnvironmentLookup;
  readonly lastVisitedAt: (thread: T) => string | undefined;
}): T[] {
  const rank = new Map<T, number>();
  return selectListedThreads(input, (thread) => {
    const urgency = threadNeedsYou({ ...thread, lastVisitedAt: input.lastVisitedAt(thread) });
    if (urgency !== null) rank.set(thread, urgency);
    return urgency !== null;
  }).sort(
    (left, right) =>
      rank.get(left)! - rank.get(right)! ||
      needsYouSince(left) - needsYouSince(right) ||
      left.id.localeCompare(right.id) ||
      left.environmentId.localeCompare(right.environmentId),
  );
}
