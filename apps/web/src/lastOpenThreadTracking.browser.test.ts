import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { startLastOpenThreadTracking } from "./appInit";
import {
  __resetStartupRestoreForTests,
  readLastOpenThread,
  readStartupThread,
  recordLastOpenThread,
} from "./lastOpenThread";
import type { AppRouter } from "./router";

vi.mock("~/env", () => ({ isElectron: true }));

const savedRef = scopeThreadRef("env-1" as EnvironmentId, "thread-1" as ThreadId);

/**
 * A router stand-in: `resolve` is what the real router does when a navigation settles.
 * Disposing ends the launch, so the next test starts from nothing saved.
 */
function launch(options: { readonly saved: boolean }) {
  window.localStorage.clear();
  __resetStartupRestoreForTests();
  if (options.saved) recordLastOpenThread({ kind: "server", threadRef: savedRef });
  const listeners: Array<() => void> = [];
  const state = {
    location: { pathname: "/" },
    matches: [{ params: {} as Record<string, string> }],
  };
  const router = {
    state,
    subscribe: (_event: string, listener: () => void) => void listeners.push(listener),
  } as unknown as AppRouter;
  startLastOpenThreadTracking(router);
  return {
    resolve(pathname: string, params: Record<string, string> = {}) {
      state.location.pathname = pathname;
      state.matches = [{ params }];
      listeners.forEach((listener) => listener());
    },
    [Symbol.dispose]: () => window.localStorage.clear(),
  };
}

describe("desktop last open thread tracking", () => {
  it("reopens the saved chat while the start page is the only page seen", () => {
    using app = launch({ saved: true });
    app.resolve("/");
    expect(readStartupThread()).toEqual(savedRef);
  });

  it("saves the chat on screen when the route changes", () => {
    using app = launch({ saved: false });
    app.resolve("/env-2/thread-2", { environmentId: "env-2", threadId: "thread-2" });
    expect(readLastOpenThread()).toEqual(
      scopeThreadRef("env-2" as EnvironmentId, "thread-2" as ThreadId),
    );
  });

  it("stops reopening once any other page is visited, so Home does not jump back", () => {
    using app = launch({ saved: true });
    app.resolve("/settings");
    app.resolve("/");
    expect(readStartupThread()).toBeNull();
    // The saved chat itself is kept for the next launch.
    expect(readLastOpenThread()).toEqual(savedRef);
  });
});
