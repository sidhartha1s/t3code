import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { DraftId } from "./composerDraftStore";
import {
  closeStartupRestore,
  readLastOpenThread,
  readStartupThread,
  recordLastOpenThread,
  startupStep,
} from "./lastOpenThread";
import { createMemoryStorage } from "./lib/storage";

const threadRef = scopeThreadRef("env-1" as EnvironmentId, "thread-1" as ThreadId);

describe("last open thread", () => {
  it("reopens the thread that was on screen", () => {
    const storage = createMemoryStorage();
    recordLastOpenThread({ kind: "server", threadRef }, storage);
    expect(readLastOpenThread(storage)).toEqual(threadRef);
  });

  it("keeps the thread while a page that is not a thread is open", () => {
    const storage = createMemoryStorage();
    recordLastOpenThread({ kind: "server", threadRef }, storage);
    recordLastOpenThread(null, storage);
    expect(readLastOpenThread(storage)).toEqual(threadRef);
  });

  it("forgets the thread once a new draft is on screen", () => {
    const storage = createMemoryStorage();
    recordLastOpenThread({ kind: "server", threadRef }, storage);
    recordLastOpenThread({ kind: "draft", draftId: "draft-1" as DraftId }, storage);
    expect(readLastOpenThread(storage)).toBeNull();
  });

  it("treats a value it did not write as nothing saved", () => {
    const storage = createMemoryStorage();
    storage.setItem("t3code:last-open-thread:v1", "{not json");
    expect(readLastOpenThread(storage)).toBeNull();
    storage.setItem("t3code:last-open-thread:v1", JSON.stringify({ threadId: 4 }));
    expect(readLastOpenThread(storage)).toBeNull();
  });

  it("stops reopening once the launch has landed", () => {
    const storage = createMemoryStorage();
    recordLastOpenThread({ kind: "server", threadRef }, storage);
    expect(readStartupThread(storage)).toEqual(threadRef);
    closeStartupRestore();
    expect(readStartupThread(storage)).toBeNull();
  });
});

describe("start page step for a saved thread", () => {
  const waiting = {
    hasSavedThread: true,
    listed: false,
    environmentSettled: false,
    waitExpired: false,
  };

  it("starts a draft when nothing is saved", () => {
    expect(startupStep({ ...waiting, hasSavedThread: false })).toBe("draft");
  });

  it("reopens the saved thread once it is listed, even after the wait ran out", () => {
    expect(startupStep({ ...waiting, listed: true, waitExpired: true })).toBe("reopen");
  });

  it("waits while the thread's environment is still loading", () => {
    expect(startupStep(waiting)).toBe("wait");
  });

  it("starts a draft when the environment settled without the thread", () => {
    expect(startupStep({ ...waiting, environmentSettled: true })).toBe("draft");
  });

  it("starts a draft when the environment never answers within the wait", () => {
    expect(startupStep({ ...waiting, waitExpired: true })).toBe("draft");
  });
});
