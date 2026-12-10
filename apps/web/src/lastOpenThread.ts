import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import type { RouterHistory } from "@tanstack/react-router";

import { resolveStorage, type StateStorage } from "./lib/storage";
import type { ThreadRouteTarget } from "./threadRoutes";

const LAST_OPEN_THREAD_KEY = "t3code:last-open-thread:v1";

const browserStorage = (): StateStorage =>
  resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined);

/** A thread on screen becomes the reopen target; a draft clears it; other pages keep it. */
export function recordLastOpenThread(
  target: ThreadRouteTarget | null,
  storage: StateStorage = browserStorage(),
): void {
  if (target?.kind === "server") {
    storage.setItem(LAST_OPEN_THREAD_KEY, JSON.stringify(target.threadRef));
  } else if (target?.kind === "draft") {
    storage.removeItem(LAST_OPEN_THREAD_KEY);
  }
}

export function readLastOpenThread(
  storage: StateStorage = browserStorage(),
): ScopedThreadRef | null {
  const raw = storage.getItem(LAST_OPEN_THREAD_KEY);
  if (typeof raw !== "string") return null;
  let saved: unknown;
  try {
    saved = JSON.parse(raw);
  } catch {
    // A value this code did not write is the same as no saved thread.
    return null;
  }
  if (typeof saved !== "object" || saved === null) return null;
  const { environmentId, threadId } = saved as Record<string, unknown>;
  if (typeof environmentId !== "string" || typeof threadId !== "string") return null;
  return scopeThreadRef(environmentId as EnvironmentId, threadId as ThreadId);
}

/**
 * Starts the app on the saved thread by rewriting the first history entry, so the launch takes
 * the same path as a reload on that thread. Redirecting from the start page's `beforeLoad`
 * instead left the desktop app on its boot screen.
 */
export function reopenLastThread(
  history: RouterHistory,
  storage: StateStorage = browserStorage(),
): void {
  if (history.location.pathname !== "/") return;
  const threadRef = readLastOpenThread(storage);
  if (threadRef === null) return;
  history.replace(
    `/${encodeURIComponent(threadRef.environmentId)}/${encodeURIComponent(threadRef.threadId)}`,
  );
}
