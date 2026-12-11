import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ScopedThreadRef, ThreadId } from "@t3tools/contracts";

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

let startupRestoreOpen = true;

/** Ends this launch's reopen: later visits to the start page are the user's own navigation. */
export function closeStartupRestore(): void {
  startupRestoreOpen = false;
}

/** Starts a launch over, for tests that share this module. */
export function __resetStartupRestoreForTests(): void {
  startupRestoreOpen = true;
}

/** The thread the start page reopens, until this launch has put a thread or draft on screen. */
export function readStartupThread(storage?: StateStorage): ScopedThreadRef | null {
  return startupRestoreOpen ? readLastOpenThread(storage) : null;
}

/** How long the start page holds for the saved thread before it gives the user a draft instead. */
export const STARTUP_REOPEN_WAIT_MS = 8_000;

export type StartupStep = "reopen" | "wait" | "draft";

/**
 * What the start page does about the saved thread. It waits only while that thread could still
 * be listed: its environment is still loading and the wait has not run out.
 */
export function startupStep(input: {
  readonly hasSavedThread: boolean;
  readonly listed: boolean;
  readonly environmentSettled: boolean;
  readonly waitExpired: boolean;
}): StartupStep {
  if (!input.hasSavedThread) return "draft";
  if (input.listed) return "reopen";
  return input.environmentSettled || input.waitExpired ? "draft" : "wait";
}
