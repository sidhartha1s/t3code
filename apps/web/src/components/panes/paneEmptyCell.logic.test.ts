import { EnvironmentId, RunId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadFixture, type ThreadFixtureOverrides } from "../../test-fixtures";
import type { Thread } from "../../types";
import { selectPaneCandidates } from "./paneEmptyCell.logic";

const environmentId = EnvironmentId.make("environment-local");
const NOW = "2026-03-10T12:00:00.000Z";
const VISITED = "2026-03-10T09:00:00.000Z";

function thread(id: string, overrides: ThreadFixtureOverrides = {}): Thread {
  return makeThreadFixture({
    id: ThreadId.make(id),
    environmentId,
    lastVisitedAt: VISITED,
    ...overrides,
  });
}

const unread: ThreadFixtureOverrides = {
  latestRun: {
    runId: RunId.make("run-completed"),
    status: "completed",
    requestedAt: "2026-03-10T08:00:00.000Z",
    startedAt: "2026-03-10T08:00:00.000Z",
    completedAt: "2026-03-10T10:00:00.000Z",
    assistantMessageId: null,
  },
};

const running: ThreadFixtureOverrides = {
  runtime: {
    status: "running",
    activeRunId: RunId.make("run-active"),
    activityStartedAt: "2026-03-10T11:00:00.000Z",
    providerInstanceId: makeThreadFixture().providerInstanceId,
    providerName: null,
    lastError: null,
    updatedAt: NOW,
  },
};

function candidates(threads: Thread[], onScreen: readonly string[] = []) {
  const { needsYou, moving } = selectPaneCandidates({
    threads,
    now: NOW,
    delegatedUnderParent: new Set(),
    environments: new Set([environmentId]),
    lastVisitedAt: (candidate) => candidate.lastVisitedAt ?? undefined,
    isOnScreen: (candidate) => onScreen.includes(candidate.id),
  });
  return { needsYou: needsYou.map((item) => item.id), moving: moving.map((item) => item.id) };
}

describe("selectPaneCandidates", () => {
  it("offers the chats that need the user and the chats at work, and no idle ones", () => {
    expect(
      candidates([thread("waiting", unread), thread("working", running), thread("idle")]),
    ).toEqual({ needsYou: ["waiting"], moving: ["working"] });
  });

  it("leaves out subagent, side and delegated chats, as thread search does", () => {
    const parent = thread("parent", unread);
    const child = { rootThreadId: parent.id, parentThreadId: parent.id };
    expect(
      candidates([
        parent,
        thread("subagent", {
          ...running,
          lineage: { ...child, relationshipToParent: "subagent" },
        }),
        thread("side-chat", {
          ...unread,
          lineage: { ...child, relationshipToParent: "fork", sideChat: true },
        }),
        // The sidebar lists a delegated chat whose parent is not there to nest it under.
        thread("delegated", {
          ...unread,
          delegatedFrom: { environmentId, threadId: ThreadId.make("elsewhere"), title: "Parent" },
        }),
      ]),
    ).toEqual({ needsYou: ["parent"], moving: [] });
  });

  it("leaves out a chat that is already on screen", () => {
    expect(
      candidates([thread("waiting", unread), thread("working", running)], ["waiting"]),
    ).toEqual({ needsYou: [], moving: ["working"] });
  });
});
