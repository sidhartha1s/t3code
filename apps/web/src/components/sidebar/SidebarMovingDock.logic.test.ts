import { threadKey } from "@t3tools/client-runtime/state/entities";
import { EnvironmentId, ProjectId, RunId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadFixture, type ThreadFixtureOverrides } from "../../test-fixtures";
import type { Thread } from "../../types";
import { threadIsMoving } from "../Sidebar.logic";
import { selectMovingThreads } from "./SidebarMovingDock.logic";

const environmentId = EnvironmentId.make("environment-local");
const NOW = "2026-03-10T12:00:00.000Z";

function runtime(
  status: NonNullable<Thread["runtime"]>["status"],
  activityStartedAt?: string,
): ThreadFixtureOverrides {
  return {
    runtime: {
      status,
      activeRunId: RunId.make("run-active"),
      ...(activityStartedAt === undefined ? {} : { activityStartedAt }),
      providerInstanceId: makeThreadFixture().providerInstanceId,
      providerName: null,
      lastError: null,
      updatedAt: NOW,
    },
  };
}

function thread(id: string, overrides: ThreadFixtureOverrides = {}): Thread {
  return makeThreadFixture({ id: ThreadId.make(id), environmentId, ...overrides });
}

describe("threadIsMoving", () => {
  it.each([
    ["running", runtime("running")],
    ["waiting on a tool", runtime("waiting")],
    ["preparing", runtime("preparing")],
    ["starting", runtime("starting")],
    ["queued", runtime("queued")],
    ["working through a delegated task", { remoteWorking: true }],
  ] satisfies [string, ThreadFixtureOverrides][])("is true while %s", (_name, overrides) => {
    expect(threadIsMoving(thread("moving", overrides))).toBe(true);
  });

  it.each([
    ["idle", {}],
    ["done", runtime("completed")],
    ["blocked on another thread", { ...runtime("running"), blockedOnThreadWait: true }],
    ["asking for approval", { ...runtime("running"), hasPendingApprovals: true }],
    [
      "on a machine that is reconnecting",
      { ...runtime("running"), connectionPhase: "reconnecting" },
    ],
  ] satisfies [string, ThreadFixtureOverrides][])("is false when %s", (_name, overrides) => {
    expect(threadIsMoving(thread("still", overrides))).toBe(false);
  });
});

describe("selectMovingThreads", () => {
  const select = (threads: Thread[], delegatedUnderParent: ReadonlySet<string> = new Set()) =>
    selectMovingThreads({
      threads,
      now: NOW,
      delegatedUnderParent,
      environments: new Set([environmentId]),
    }).map((candidate) => candidate.id);

  it("lists work from every project, longest-running first, then runs still starting", () => {
    expect(
      select([
        thread("idle"),
        thread("starting", runtime("starting")),
        thread("recent", runtime("running", "2026-03-10T11:50:00.000Z")),
        thread("other-project", {
          ...runtime("running", "2026-03-10T11:00:00.000Z"),
          projectId: ProjectId.make("other"),
        }),
        thread("pinned", { ...runtime("waiting", "2026-03-10T11:30:00.000Z"), pinnedAt: NOW }),
      ]),
    ).toEqual(["other-project", "pinned", "recent", "starting"]);
  });

  it("leaves out settled, snoozed, archived and delegated threads", () => {
    const delegated = thread("delegated", runtime("running"));
    expect(
      select(
        [
          thread("listed", runtime("running")),
          thread("settled", { ...runtime("running"), settledOverride: "settled", settledAt: NOW }),
          thread("snoozed", {
            ...runtime("running"),
            snoozedAt: NOW,
            snoozedUntil: "2026-03-11T09:00:00.000Z",
          }),
          thread("archived", { ...runtime("running"), archivedAt: NOW }),
          delegated,
        ],
        new Set([threadKey({ environmentId, threadId: delegated.id })]),
      ),
    ).toEqual(["listed"]);
  });
});
