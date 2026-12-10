import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { DraftId } from "./composerDraftStore";
import {
  closeStartupRestore,
  readLastOpenThread,
  readStartupThread,
  recordLastOpenThread,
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

  it("restores only while the first page is loading", () => {
    const storage = createMemoryStorage();
    recordLastOpenThread({ kind: "server", threadRef }, storage);
    expect(readStartupThread(storage)).toEqual(threadRef);
    closeStartupRestore();
    expect(readStartupThread(storage)).toBeNull();
  });
});
