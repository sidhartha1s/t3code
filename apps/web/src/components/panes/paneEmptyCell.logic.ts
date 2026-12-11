import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentLookup } from "@t3tools/client-runtime/state/thread-list";
import { filterSearchableThreads } from "@t3tools/client-runtime/state/thread-search";

import { selectMovingThreads } from "../sidebar/SidebarMovingDock.logic";
import { selectNeedsYouThreads } from "../sidebar/SidebarNeedsYou.logic";

/**
 * The chats an empty cell offers: the sidebar's Needs you and Moving lists, without subagent and
 * side chats and without the chats already on screen.
 */
export function selectPaneCandidates<T extends EnvironmentThreadShell>(input: {
  readonly threads: readonly T[];
  readonly now: string;
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly environments: EnvironmentLookup;
  readonly lastVisitedAt: (thread: T) => string | undefined;
  readonly isOnScreen: (thread: T) => boolean;
}): { readonly needsYou: T[]; readonly moving: T[] } {
  const threads = filterSearchableThreads(input.threads).filter(
    (thread) => !input.isOnScreen(thread),
  );
  return {
    needsYou: selectNeedsYouThreads({ ...input, threads }),
    moving: selectMovingThreads({ ...input, threads }),
  };
}
