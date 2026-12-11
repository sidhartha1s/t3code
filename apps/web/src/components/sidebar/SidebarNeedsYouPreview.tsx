import { useAtomValue } from "@effect/atom-react";
import { parseThreadKey, threadKey } from "@t3tools/client-runtime/state/entities";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";

import { environmentThreadDetails } from "../../state/threads";
import { cn } from "~/lib/utils";
import { resolveNeedsYouWait } from "./SidebarNeedsYouAction.logic";
import { lastAssistantReply, needsYouPreviewText } from "./SidebarNeedsYouPreview.logic";

// A string, so the row re-renders only when the reply's text changes, not on every thread event.
const lastReplyAtom = Atom.family((key: string) =>
  Atom.make((get) =>
    lastAssistantReply(get(environmentThreadDetails.visibleTurnItemsAtom(parseThreadKey(key)))),
  ).pipe(Atom.setIdleTTL(0), Atom.withLabel(`sidebar-needs-you-last-reply:${key}`)),
);

/**
 * Why a Needs-you thread waits, in one muted line. Reading the thread's detail subscribes to it
 * while the row is on screen, the way hovering a row prefetches it.
 */
export function SidebarNeedsYouPreview(props: {
  threadRef: ScopedThreadRef;
  runError: string | null;
}) {
  const pending = useAtomValue(environmentThreadDetails.pendingRequestsAtom(props.threadRef));
  const lastReply = useAtomValue(lastReplyAtom(threadKey(props.threadRef)));
  const text = needsYouPreviewText({ pending, lastReply, runError: props.runError });
  // A request the row can approve shows whole, since the user approves it from here.
  const showsWhole = resolveNeedsYouWait(pending).wait === "approval";
  return (
    <p
      data-testid="sidebar-needs-you-preview"
      className={cn(
        "min-w-0 flex-1 text-xs leading-5 text-muted-foreground",
        showsWhole ? "break-all font-mono" : "truncate",
      )}
    >
      {text}
    </p>
  );
}
