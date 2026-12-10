import { createMemoryHistory } from "@tanstack/react-router";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { DraftId } from "./composerDraftStore";
import { readLastOpenThread, recordLastOpenThread, reopenLastThread } from "./lastOpenThread";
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

  it("starts the app on the saved thread", () => {
    const storage = createMemoryStorage();
    recordLastOpenThread({ kind: "server", threadRef }, storage);
    const history = createMemoryHistory({ initialEntries: ["/"] });
    reopenLastThread(history, storage);
    expect(history.location.pathname).toBe("/env-1/thread-1");
  });

  it("leaves a launch that already names a page alone", () => {
    const storage = createMemoryStorage();
    recordLastOpenThread({ kind: "server", threadRef }, storage);
    const history = createMemoryHistory({ initialEntries: ["/settings/general"] });
    reopenLastThread(history, storage);
    expect(history.location.pathname).toBe("/settings/general");
  });

  it("starts on the start page when nothing is saved", () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    reopenLastThread(history, createMemoryStorage());
    expect(history.location.pathname).toBe("/");
  });
});
