import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { ScopedThreadRef } from "@t3tools/contracts";

import { canOpenThreadInPanel } from "../../lib/sideChatPane";

const SPLIT_MENU_LIMIT = 8;

/**
 * The threads the Split menu offers beside `hostRef`: the ones its panel can host (same machine,
 * not itself) that are not archived, most recently active first.
 */
export function selectSplitCandidates(
  threads: readonly EnvironmentThreadShell[],
  hostRef: ScopedThreadRef | null,
  limit = SPLIT_MENU_LIMIT,
): EnvironmentThreadShell[] {
  return threads
    .filter(
      (thread) =>
        thread.archivedAt === null &&
        canOpenThreadInPanel(scopeThreadRef(thread.environmentId, thread.id), hostRef),
    )
    .toSorted(
      (left, right) =>
        right.updatedAt.localeCompare(left.updatedAt) || left.id.localeCompare(right.id),
    )
    .slice(0, limit);
}
