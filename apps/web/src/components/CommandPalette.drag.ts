import type { ScopedThreadRef } from "@t3tools/contracts";
import { dispatchCommandPalette } from "../commandPaletteStore";
import { startThreadContextDrag } from "./chat/threadContextDrag";

export function startPaletteThreadDrag(
  event: PointerEvent,
  thread: ScopedThreadRef,
  title: string,
) {
  // The document-owned sensor must survive closing and unmounting the palette on activation.
  return startThreadContextDrag(event, thread, title, () =>
    dispatchCommandPalette({ _tag: "SetOpen", open: false }),
  );
}
