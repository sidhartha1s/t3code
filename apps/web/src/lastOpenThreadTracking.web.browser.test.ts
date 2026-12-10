import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import { startLastOpenThreadTracking } from "./appInit";
import {
  __resetStartupRestoreForTests,
  readStartupThread,
  recordLastOpenThread,
} from "./lastOpenThread";
import type { AppRouter } from "./router";

vi.mock("~/env", () => ({ isElectron: false }));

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

describe("web last open thread tracking", () => {
  it("never reopens a saved chat", () => {
    using app = launch({ saved: true });
    app.resolve("/");
    expect(readStartupThread()).toBeNull();
  });
});
