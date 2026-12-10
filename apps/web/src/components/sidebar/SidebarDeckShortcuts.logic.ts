import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentLookup } from "@t3tools/client-runtime/state/thread-list";
import type { DeckKeybindingCommand } from "@t3tools/contracts";

import { selectMovingThreads } from "./SidebarMovingDock.logic";
import { selectNeedsYouThreads } from "./SidebarNeedsYou.logic";

interface ThreadRefLike {
  readonly environmentId: string;
  readonly threadId: string;
}

const isThread = (thread: EnvironmentThreadShell, ref: ThreadRefLike | null) =>
  ref !== null && thread.environmentId === ref.environmentId && thread.id === ref.threadId;

/**
 * The first thread `eligible` accepts, walking `threads` one `step` at a time from `current` and
 * wrapping. Without `current` in the list the walk starts before the first (or after the last).
 * Never `current` itself.
 */
function cycleFrom<T extends EnvironmentThreadShell>(
  threads: readonly T[],
  current: ThreadRefLike | null,
  step: 1 | -1,
  eligible: (thread: T) => boolean = () => true,
): T | null {
  const count = threads.length;
  const index = threads.findIndex((thread) => isThread(thread, current));
  const start = index !== -1 ? index : step === 1 ? -1 : count;
  for (let offset = 1; offset <= count; offset += 1) {
    const thread = threads[(((start + step * offset) % count) + count) % count]!;
    if (!isThread(thread, current) && eligible(thread)) return thread;
  }
  return null;
}

/**
 * The thread a Deck command goes to: the next or previous one in the Needs you list's order, the
 * next one that can open beside `current`, or the next one in the Moving dock. Null when there is
 * none other than `current`.
 */
export function resolveDeckTarget<T extends EnvironmentThreadShell>(input: {
  readonly command: DeckKeybindingCommand;
  readonly threads: readonly T[];
  readonly now: string;
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly environments: EnvironmentLookup;
  readonly lastVisitedAt: (thread: T) => string | undefined;
  readonly current: ThreadRefLike | null;
  readonly canOpenBeside: (thread: T) => boolean;
}): T | null {
  const { command, current } = input;
  if (command === "deck.moving.next") return cycleFrom(selectMovingThreads(input), current, 1);
  const needsYou = selectNeedsYouThreads(input);
  if (command === "deck.needsYou.previous") return cycleFrom(needsYou, current, -1);
  if (command === "deck.needsYou.openBeside") {
    return cycleFrom(needsYou, current, 1, input.canOpenBeside);
  }
  return cycleFrom(needsYou, current, 1);
}
