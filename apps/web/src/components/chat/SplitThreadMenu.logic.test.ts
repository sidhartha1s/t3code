import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadFixture, type ThreadFixtureOverrides } from "../../test-fixtures";
import { selectSplitCandidates } from "./SplitThreadMenu.logic";

const local = EnvironmentId.make("environment-local");
const remote = EnvironmentId.make("environment-remote");

function thread(id: string, updatedAt: string, overrides: ThreadFixtureOverrides = {}) {
  return makeThreadFixture({
    id: ThreadId.make(id),
    environmentId: local,
    updatedAt,
    ...overrides,
  });
}

const host = scopeThreadRef(local, ThreadId.make("host"));

describe("selectSplitCandidates", () => {
  it("offers the host machine's other live threads, most recently active first", () => {
    const threads = [
      thread("older", "2026-03-10T08:00:00.000Z"),
      thread("host", "2026-03-10T12:00:00.000Z"),
      thread("newest", "2026-03-10T11:00:00.000Z"),
      thread("archived", "2026-03-10T11:30:00.000Z", { archivedAt: "2026-03-10T11:45:00.000Z" }),
      thread("other-machine", "2026-03-10T11:50:00.000Z", { environmentId: remote }),
    ];

    expect(selectSplitCandidates(threads, host).map((candidate) => candidate.id)).toEqual([
      "newest",
      "older",
    ]);
  });

  it("offers nothing without a thread on screen", () => {
    expect(selectSplitCandidates([thread("a", "2026-03-10T08:00:00.000Z")], null)).toEqual([]);
  });

  it("keeps only the most recent threads up to the limit", () => {
    const threads = Array.from({ length: 5 }, (_, index) =>
      thread(`thread-${index}`, `2026-03-10T0${index}:00:00.000Z`),
    );

    expect(selectSplitCandidates(threads, host, 2).map((candidate) => candidate.id)).toEqual([
      "thread-4",
      "thread-3",
    ]);
  });
});
