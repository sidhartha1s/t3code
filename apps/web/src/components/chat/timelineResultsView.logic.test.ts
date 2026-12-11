import { RunId, RuntimeRequestId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";
import type { TimelineEntry, WorkLogEntry } from "../../session-logic";
import { deriveMessagesTimelineRows, type MessagesTimelineRow } from "./MessagesTimeline.logic";
import { classifyResultsRow, deriveResultsViewRows } from "./timelineResultsView.logic";

type Row = MessagesTimelineRow;
const runId = RunId.make("run-1");
const NONE = { pendingApprovalRequestIds: new Set<string>(), revealedLineIds: new Set<string>() };

const message = (id: string, role: "user" | "assistant"): Row =>
  ({
    kind: "message",
    id,
    createdAt: "2026-01-01T00:00:00Z",
    message: { id, role, text: id, runId, createdAt: "", updatedAt: "", streaming: false },
    showAssistantMeta: false,
    showAssistantCopyButton: false,
    assistantCopyStreaming: false,
  }) as unknown as Row;

const workEntry = (overrides: Partial<WorkLogEntry> = {}): WorkLogEntry => ({
  id: "entry",
  createdAt: "2026-01-01T00:00:00Z",
  runId,
  label: "Ran command",
  tone: "tool",
  itemType: "command_execution",
  toolLifecycleStatus: "completed",
  ...overrides,
});

const work = (id: string, entries: WorkLogEntry[], isExpandedToolGroup = false): Row => ({
  kind: "work",
  id,
  createdAt: "2026-01-01T00:00:00Z",
  groupedEntries: entries,
  isExpandedToolGroup,
});

const toolGroup = (id: string, hiddenCount: number, summaryKind = "mixed"): Row =>
  ({
    kind: "work-toggle",
    id,
    createdAt: "2026-01-01T00:00:00Z",
    groupId: `group:${id}`,
    hiddenCount,
    expanded: false,
    summary: "Worked",
    summaryKind,
    hasFailure: false,
  }) as Row;

const failedGroup = (id: string): Row => ({ ...toolGroup(id, 5), hasFailure: true }) as Row;
const live = (id: string, active: boolean): Row =>
  ({
    kind: "work-live",
    id,
    createdAt: "2026-01-01T00:00:00Z",
    entry: workEntry(),
    groupedEntries: [workEntry()],
    groupId: `group:${id}`,
    expanded: false,
    active,
  }) as Row;

const event = (id: string, type: string): Row =>
  ({
    kind: "event",
    id,
    createdAt: "2026-01-01T00:00:00Z",
    projectedItem: { item: { type, runId } },
  }) as unknown as Row;

const view = (rows: Row[], input: Partial<Parameters<typeof deriveResultsViewRows>[1]> = {}) =>
  deriveResultsViewRows(rows, { ...NONE, ...input }).map((row) =>
    row.kind === "hidden-steps" ? `${row.revealed ? "shown" : "hidden"} ${row.steps}` : row.id,
  );

describe("classifyResultsRow", () => {
  it.each([
    ["the user's message", message("u", "user"), "result"],
    ["the agent's reply", message("a", "assistant"), "result"],
    ["a group of tool calls", toolGroup("g", 4), "step"],
    ["a group of file edits", toolGroup("g", 2, "edit"), "result"],
    ["a single command", work("w", [workEntry()]), "step"],
    ["an error", work("w", [workEntry({ tone: "error", itemType: "error" })]), "result"],
    ["an answered question", work("w", [workEntry({ questionAnswer: {} as never })]), "result"],
    ["a subagent card", event("e", "subagent"), "step"],
    ["a secret request", event("e", "secret_request"), "result"],
    ["a stop", event("e", "run_interrupt_result"), "result"],
    ["a group whose last tool call failed", failedGroup("g"), "result"],
    [
      "a single failed command",
      work("w", [workEntry({ toolLifecycleStatus: "failed" })]),
      "result",
    ],
    ["the live thinking line", { kind: "thinking", id: "t", createdAt: null } as Row, "result"],
    ["the tool call running now", live("l", true), "result"],
    ["a live row that stopped being the current one", live("l", false), "step"],
    ["the turn's working line", { kind: "working", id: "w", createdAt: null } as Row, "result"],
  ] as const)("classifies %s as %s", (_name, row, expected) => {
    expect(classifyResultsRow(row, NONE)).toBe(expected);
  });

  it("keeps an approval only while it waits for the user", () => {
    const requestId = RuntimeRequestId.make("request-1");
    const approval = work("approval", [
      workEntry({
        itemType: "approval_request",
        projectedItem: { item: { type: "approval_request", requestId } } as never,
      }),
    ]);
    expect(classifyResultsRow(approval, { pendingApprovalRequestIds: new Set([requestId]) })).toBe(
      "result",
    );
    expect(classifyResultsRow(approval, NONE)).toBe("step");
  });
});

describe("deriveResultsViewRows", () => {
  const turn = [
    message("u1", "user"),
    toolGroup("g1", 5),
    work("w1", [workEntry()]),
    message("a1", "assistant"),
    toolGroup("g2", 3),
    toolGroup("edits", 2, "edit"),
    message("a2", "assistant"),
    message("u2", "user"),
    toolGroup("g3", 4),
    message("a3", "assistant"),
  ];

  it("replaces each run of steps in a turn with one line counting them", () => {
    expect(view(turn)).toEqual([
      "u1",
      "hidden 6",
      "a1",
      "hidden 3",
      "edits",
      "a2",
      "u2",
      "hidden 4",
      "a3",
    ]);
  });

  it("shows only the clicked line's steps, under the line, which hides them again", () => {
    expect(view(turn, { revealedLineIds: new Set(["hidden-steps:u1:1"]) })).toEqual([
      "u1",
      "hidden 6",
      "a1",
      "shown 3",
      "g2",
      "edits",
      "a2",
      "u2",
      "hidden 4",
      "a3",
    ]);
  });

  it("reveals the run holding find's match only when the match is hidden", () => {
    expect(view(turn, { showRowId: "g3" }).slice(-3)).toEqual(["shown 4", "g3", "a3"]);
    expect(view(turn, { showRowId: "a3" })).toEqual(view(turn));
  });

  it("keeps a line's id when it is revealed, so the clicked line is the scroll anchor", () => {
    const ids = (revealedLineIds: Set<string>) =>
      deriveResultsViewRows(turn, { ...NONE, revealedLineIds })
        .filter((row) => row.kind === "hidden-steps")
        .map((row) => row.id);
    expect(ids(new Set(["hidden-steps:u1:0"]))).toEqual(ids(new Set()));
  });

  it("gives each line an id stable within its turn", () => {
    const ids = deriveResultsViewRows(turn, NONE)
      .filter((row) => row.kind === "hidden-steps")
      .map((row) => row.id);
    expect(ids).toEqual(["hidden-steps:u1:0", "hidden-steps:u1:1", "hidden-steps:u2:0"]);
  });

  it("shows an expanded group's content only under a header it shows", () => {
    const rows = [
      message("u1", "user"),
      toolGroup("edits", 1, "edit"),
      work("edits:details", [workEntry()], true),
      toolGroup("mixed", 1),
      work("mixed:details", [workEntry()], true),
      message("a1", "assistant"),
    ];
    expect(view(rows)).toEqual(["u1", "edits", "edits:details", "hidden 1", "a1"]);
  });
});

describe("results view over derived rows", () => {
  const at = (second: number) => `2026-01-01T00:00:${String(second).padStart(2, "0")}Z`;
  const entries = [
    ["user", "user"],
    ["work-1", "work"],
    ["reply-1", "assistant"],
    ["work-2", "work"],
    ["reply-2", "assistant"],
  ].map(([id, kind], index): TimelineEntry => {
    const createdAt = at(index + 1);
    return kind === "work"
      ? {
          id: id!,
          kind: "work",
          createdAt,
          entry: workEntry({ id: `${id}-entry`, createdAt }),
        }
      : {
          id: id!,
          kind: "message",
          createdAt,
          message: {
            id: id as never,
            role: kind as "user" | "assistant",
            text: id!,
            runId,
            createdAt,
            updatedAt: createdAt,
            streaming: false,
          },
        };
  });
  const input = {
    timelineEntries: entries,
    latestRun: { runId, status: "completed" as const, startedAt: at(0), completedAt: at(9) },
    isWorking: false,
    turnDiffSummaries: [],
    supportsConversationRollback: false,
  };

  it("folds a finished turn in the everything view", () => {
    expect(deriveMessagesTimelineRows(input).map((row) => row.id)).toEqual([
      "user",
      "turn-fold:run-1",
      "reply-2",
    ]);
  });

  it("shows every reply of a finished turn in the results view", () => {
    const rows = deriveMessagesTimelineRows({ ...input, unfoldTurns: true });
    expect(view(rows)).toEqual(["user", "hidden 1", "reply-1", "hidden 1", "reply-2"]);
  });
});
