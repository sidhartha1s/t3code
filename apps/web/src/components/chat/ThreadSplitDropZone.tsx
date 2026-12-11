import { T } from "gt-react";
import { Columns2Icon } from "lucide-react";

import { useThreadSplitDropActive } from "./threadContextDrag";

/** The right half of `threadKey`'s chat, shown while a dragged thread would open there. */
export function ThreadSplitDropZone(props: { threadKey: string }) {
  if (!useThreadSplitDropActive(props.threadKey)) return null;
  return (
    <div
      className="pointer-events-none absolute inset-y-2 right-2 left-1/2 z-50 flex items-center justify-center rounded-2xl border-2 border-dashed border-primary/70 bg-primary/15"
      data-thread-split-drop-zone="right"
    >
      <div
        role="status"
        className="flex items-center gap-2 rounded-full border border-primary/25 bg-background/95 px-4 py-2.5 text-sm font-medium text-foreground shadow-lg"
      >
        <Columns2Icon className="size-4 text-primary" aria-hidden="true" />
        <T>Open beside current thread</T>
      </div>
    </div>
  );
}
