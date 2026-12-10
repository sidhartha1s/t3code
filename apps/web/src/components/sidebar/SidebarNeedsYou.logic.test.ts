import { threadKey } from "@t3tools/client-runtime/state/entities";
import { EnvironmentId, ProjectId, RunId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadFixture, type ThreadFixtureOverrides } from "../../test-fixtures";
import type { Thread } from "../../types";
import { threadNeedsYou } from "../Sidebar.logic";
import { selectNeedsYouThreads } from "./SidebarNeedsYou.logic";

const environmentId = EnvironmentId.make("environment-local");
const NOW = "2026-03-10T12:00:00.000Z";
const VISITED = "2026-03-10T09:00:00.000Z";

function run(status: "completed" | "failed" | "running", completedAt: string | null) {
  return {
    runId: RunId.make(`run-${status}`),
    status,
    requestedAt: "2026-03-10T08:00:00.000Z",
    startedAt: "2026-03-10T08:00:00.000Z",
    completedAt,
    assistantMessageId: null,
  };
}

function thread(id: string, overrides: ThreadFixtureOverrides = {}): Thread {
  return makeThreadFixture({
    id: ThreadId.make(id),
    environmentId,
    lastVisitedAt: VISITED,
    ...overrides,
  });
}

const waitingOn = {
  approval: { hasPendingApprovals: true },
  input: { hasPendingUserInput: true, pendingUserInputAt: "2026-03-10T10:00:00.000Z" },
  guest: { pendingGuestMessageCount: 1 },
  failed: { latestRun: run("failed", "2026-03-10T10:00:00.000Z") },
  plan: {
    interactionMode: "plan",
    hasActionableProposedPlan: true,
    latestRun: run("completed", "2026-03-10T08:30:00.000Z"),
  },
  unread: { latestRun: run("completed", "2026-03-10T10:00:00.000Z") },
} satisfies Record<string, ThreadFixtureOverrides>;

describe("threadNeedsYou", () => {
  it.each(Object.entries(waitingOn))("is true for %s", (_name, overrides) => {
    expect(threadNeedsYou(thread("waiting", overrides))).not.toBeNull();
  });

  it.each([
    ["an idle thread", {}],
    ["a result already read", { latestRun: run("completed", "2026-03-10T08:30:00.000Z") }],
    ["a failure already read", { latestRun: run("failed", "2026-03-10T08:30:00.000Z") }],
    [
      "running work",
      {
        latestRun: run("running", null),
        runtime: {
          status: "running",
          activeRunId: RunId.make("run-running"),
          providerInstanceId: makeThreadFixture().providerInstanceId,
          providerName: null,
          lastError: null,
          updatedAt: NOW,
        },
      },
    ],
  ] satisfies [string, ThreadFixtureOverrides][])("is false for %s", (_name, overrides) => {
    expect(threadNeedsYou(thread("quiet", overrides))).toBeNull();
  });
});

describe("selectNeedsYouThreads", () => {
  const select = (threads: Thread[], delegatedUnderParent: ReadonlySet<string> = new Set()) =>
    selectNeedsYouThreads({
      threads,
      now: NOW,
      delegatedUnderParent,
      environments: new Set([environmentId]),
      lastVisitedAt: (candidate) => candidate.lastVisitedAt ?? undefined,
    }).map((candidate) => candidate.id);

  it("lists waiting threads from every project: decisions, then reviews, then results, oldest first", () => {
    expect(
      select([
        thread("idle"),
        thread("unread-other-project", { ...waitingOn.unread, projectId: ProjectId.make("other") }),
        thread("input", waitingOn.input),
        thread("failed-earlier", { latestRun: run("failed", "2026-03-10T09:30:00.000Z") }),
        thread("pinned-approval", {
          ...waitingOn.approval,
          pinnedAt: NOW,
          runtime: {
            status: "waiting",
            activeRunId: RunId.make("run-running"),
            providerInstanceId: makeThreadFixture().providerInstanceId,
            providerName: null,
            lastError: null,
            updatedAt: "2026-03-10T11:00:00.000Z",
          },
        }),
      ]),
    ).toEqual(["input", "pinned-approval", "failed-earlier", "unread-other-project"]);
  });

  it("leaves out settled, snoozed, archived and delegated threads", () => {
    const delegated = thread("delegated", waitingOn.unread);
    expect(
      select(
        [
          thread("listed", waitingOn.unread),
          thread("settled", { ...waitingOn.unread, settledOverride: "settled", settledAt: NOW }),
          thread("snoozed", {
            ...waitingOn.unread,
            snoozedAt: VISITED,
            snoozedUntil: "2026-03-11T09:00:00.000Z",
          }),
          thread("archived", { ...waitingOn.unread, archivedAt: VISITED }),
          delegated,
        ],
        new Set([threadKey({ environmentId, threadId: delegated.id })]),
      ),
    ).toEqual(["listed"]);
  });

  it("drops a result once the user has seen it on this client", () => {
    const unread = thread("unread", { ...waitingOn.unread, lastVisitedAt: null });
    expect(
      selectNeedsYouThreads({
        threads: [unread],
        now: NOW,
        delegatedUnderParent: new Set(),
        environments: new Set([environmentId]),
        lastVisitedAt: () => "2026-03-10T11:00:00.000Z",
      }),
    ).toEqual([]);
  });
});
