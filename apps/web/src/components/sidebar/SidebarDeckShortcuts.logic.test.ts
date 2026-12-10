import { type DeckKeybindingCommand, EnvironmentId, RunId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadFixture, type ThreadFixtureOverrides } from "../../test-fixtures";
import type { Thread } from "../../types";
import { resolveDeckTarget } from "./SidebarDeckShortcuts.logic";

const environmentId = EnvironmentId.make("environment-local");
const NOW = "2026-03-10T12:00:00.000Z";

function thread(id: string, overrides: ThreadFixtureOverrides = {}): Thread {
  return makeThreadFixture({
    id: ThreadId.make(id),
    environmentId,
    lastVisitedAt: NOW,
    ...overrides,
  });
}

// Waiting on an answer since `at`; the Needs you list puts the oldest wait first.
const asking = (id: string, at: string, overrides: ThreadFixtureOverrides = {}) =>
  thread(id, { hasPendingUserInput: true, pendingUserInputAt: at, ...overrides });

function running(id: string, startedAt: string): Thread {
  const runId = RunId.make(`run-${id}`);
  return thread(id, {
    runtime: {
      status: "running",
      activeRunId: runId,
      providerInstanceId: makeThreadFixture().providerInstanceId,
      providerName: null,
      lastError: null,
      updatedAt: NOW,
    },
    latestRun: {
      runId,
      status: "running",
      requestedAt: startedAt,
      startedAt,
      completedAt: null,
      assistantMessageId: null,
    },
  });
}

// Listed out of order on purpose: the commands follow the Needs you list, not this array.
const threads = [
  asking("late", "2026-03-10T11:00:00.000Z"),
  thread("idle"),
  asking("early", "2026-03-10T08:00:00.000Z"),
  running("moving-young", "2026-03-10T11:30:00.000Z"),
  asking("middle", "2026-03-10T09:00:00.000Z"),
  running("moving-old", "2026-03-10T10:00:00.000Z"),
];

function target(
  command: DeckKeybindingCommand,
  current: string | null,
  canOpenBeside: (thread: Thread) => boolean = () => true,
) {
  return (
    resolveDeckTarget({
      command,
      threads,
      now: NOW,
      delegatedUnderParent: new Set(),
      environments: new Set([environmentId]),
      lastVisitedAt: (candidate) => candidate.lastVisitedAt ?? undefined,
      current: current === null ? null : { environmentId, threadId: current },
      canOpenBeside,
    })?.id ?? null
  );
}

describe("resolveDeckTarget", () => {
  it("steps forward through the Needs you order and wraps", () => {
    expect(target("deck.needsYou.next", "early")).toBe("middle");
    expect(target("deck.needsYou.next", "middle")).toBe("late");
    expect(target("deck.needsYou.next", "late")).toBe("early");
  });

  it("steps backward and wraps", () => {
    expect(target("deck.needsYou.previous", "middle")).toBe("early");
    expect(target("deck.needsYou.previous", "early")).toBe("late");
  });

  it("starts at the first (or last) waiting thread from a thread that is not waiting", () => {
    expect(target("deck.needsYou.next", "idle")).toBe("early");
    expect(target("deck.needsYou.next", null)).toBe("early");
    expect(target("deck.needsYou.previous", "idle")).toBe("late");
  });

  it("opens beside only a thread the panel can take, never the current one", () => {
    expect(target("deck.needsYou.openBeside", "early")).toBe("middle");
    expect(
      target("deck.needsYou.openBeside", "early", (candidate) => candidate.id !== "middle"),
    ).toBe("late");
    expect(target("deck.needsYou.openBeside", "early", () => false)).toBeNull();
  });

  it("jumps through the Moving dock, longest-running first, and wraps", () => {
    expect(target("deck.moving.next", "idle")).toBe("moving-old");
    expect(target("deck.moving.next", "moving-old")).toBe("moving-young");
    expect(target("deck.moving.next", "moving-young")).toBe("moving-old");
  });

  it("goes nowhere when the current thread is the only one listed", () => {
    expect(
      resolveDeckTarget({
        command: "deck.needsYou.next",
        threads: [asking("only", NOW)],
        now: NOW,
        delegatedUnderParent: new Set(),
        environments: new Set([environmentId]),
        lastVisitedAt: () => undefined,
        current: { environmentId, threadId: "only" },
        canOpenBeside: () => true,
      }),
    ).toBeNull();
  });
});
