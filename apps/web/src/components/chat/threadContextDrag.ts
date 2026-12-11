import type { EnvironmentId, ScopedThreadRef } from "@t3tools/contracts";
import { type RefObject, useEffect, useEffectEvent, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

import { dropOnPane, findPaneDrop, type PaneDropHover } from "../panes/paneDrop";
import { isSamePaneDropTarget } from "../panes/paneDrop.logic";
import { SidebarPointerSensor } from "../Sidebar.pointer";
import type { ThreadContextDropRef } from "./threadContextDrop.logic";

export const THREAD_CONTEXT_DROP_EVENT = "t3-thread-context-drop";

export function useThreadContextDrop(
  targetRef: RefObject<EventTarget | null>,
  environmentId: EnvironmentId,
  targetKey: string,
  onDrop: (refs: ReadonlyArray<ThreadContextDropRef>, isActive: () => boolean) => void,
) {
  const handleDrop = useEffectEvent(onDrop);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes the target element to thread-context drop events and marks old drops inactive
  useEffect(() => {
    const target = targetRef.current;
    if (!target) return;
    let active = true;
    const listener = (event: Event) =>
      handleDrop((event as CustomEvent<ReadonlyArray<ThreadContextDropRef>>).detail, () => active);
    target.addEventListener(THREAD_CONTEXT_DROP_EVENT, listener);
    return () => {
      active = false;
      target.removeEventListener(THREAD_CONTEXT_DROP_EVENT, listener);
    };
  }, [
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- A new environment or target ends the previous listener, so isActive reports false to drops still in flight for it.
    environmentId,
    targetKey,
    targetRef,
  ]);
}

const DROP_TARGET_ATTRIBUTE = "data-thread-context-drop";
const DROP_TARGET_SELECTOR = `[${DROP_TARGET_ATTRIBUTE}]`;
const DROP_OVER_ATTRIBUTE = "data-thread-context-over";

export interface ThreadContextDragGhost {
  readonly x: number;
  readonly y: number;
  readonly title: string;
  readonly count: number;
  /** The pane the pointer is over and what releasing there does; the same object until that changes. */
  readonly paneDrop: PaneDropHover | null;
}

let ghost: ThreadContextDragGhost | null = null;
const listeners = new Set<() => void>();

function setGhost(next: ThreadContextDragGhost | null) {
  if (ghost === next) return;
  ghost = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useThreadContextDragGhost(): ThreadContextDragGhost | null {
  return useSyncExternalStore(
    subscribe,
    () => ghost,
    () => null,
  );
}

/** What releasing the dragged thread would do to the panes; changes only between zones. */
export function usePaneDropHover(): PaneDropHover | null {
  return useSyncExternalStore(
    subscribe,
    () => ghost?.paneDrop ?? null,
    () => null,
  );
}

let overTarget: HTMLElement | null = null;

function findDropTarget(point: { x: number; y: number }): HTMLElement | null {
  return (
    document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>(DROP_TARGET_SELECTOR) ?? null
  );
}

export function moveThreadContextDrag(
  point: { x: number; y: number },
  drag: { title: string; threads: ReadonlyArray<ScopedThreadRef> },
) {
  const target = findDropTarget(point);
  if (target !== overTarget) {
    overTarget?.removeAttribute(DROP_OVER_ATTRIBUTE);
    target?.setAttribute(DROP_OVER_ATTRIBUTE, "true");
    overTarget = target;
  }
  // The composer takes the drop as context; the rest of a pane opens the thread in a pane.
  const paneDrop = target === null ? findPaneDrop(point, drag.threads, DROP_TARGET_SELECTOR) : null;
  const shown = ghost?.paneDrop ?? null;
  setGhost({
    x: point.x,
    y: point.y,
    title: drag.title,
    count: drag.threads.length,
    paneDrop:
      paneDrop !== null && shown !== null && isSamePaneDropTarget(paneDrop.target, shown.target)
        ? shown
        : paneDrop,
  });
}

export function endThreadContextDrag() {
  overTarget?.removeAttribute(DROP_OVER_ATTRIBUTE);
  overTarget = null;
  setGhost(null);
}

export function dropThreadContext(
  point: { x: number; y: number },
  threads: ReadonlyArray<ThreadContextDropRef>,
): boolean {
  const target = findDropTarget(point);
  if (!target) return dropOnPane(point, threads, DROP_TARGET_SELECTOR);
  if (threads.length === 0) return false;
  target.dispatchEvent(new CustomEvent(THREAD_CONTEXT_DROP_EVENT, { detail: threads }));
  return true;
}

export function threadContextDropTargetProps() {
  return { [DROP_TARGET_ATTRIBUTE]: "true" } as const;
}

/**
 * Starts a document-owned drag of one thread row that is not in the sidebar's sortable list. It
 * drops on the composer as context or on a pane, as sidebar rows do.
 */
export function startThreadContextDrag(
  event: PointerEvent,
  thread: ScopedThreadRef,
  title: string,
  onStart: () => void = () => {},
) {
  if (!event.isPrimary || event.button !== 0 || event.pointerType === "touch") return;
  const threads = [{ ...thread, title }];
  return new SidebarPointerSensor({
    event,
    active: `${thread.environmentId}:${thread.threadId}`,
    options: {
      distance: 6,
      onAttach: () => {},
      onFinish: endThreadContextDrag,
      onDrop: (point) => dropThreadContext(point, threads),
    },
    onStart: () => flushSync(onStart),
    onMove: (point) => moveThreadContextDrag(point, { title, threads }),
    onPending: () => {},
    onAbort: () => {},
    onCancel: () => {},
    onEnd: () => {},
  });
}
