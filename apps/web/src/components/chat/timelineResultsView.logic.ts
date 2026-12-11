import { toolGroupSummaryKind } from "@t3tools/client-runtime/work-log/presentation";
import type { WorkLogEntry } from "../../session-logic";
import { timelineRowHistoryEndOrdinal, type MessagesTimelineRow } from "./MessagesTimeline.logic";

type Row = MessagesTimelineRow;
type RowKind = Row["kind"];

/** `attached` rows belong to the row above them and show or hide with it. */
export type ResultsRowClass = "result" | "step" | "attached";

export interface ResultsViewContext {
  readonly pendingApprovalRequestIds: ReadonlySet<string>;
}

type ResultsRule<K extends RowKind> =
  | ResultsRowClass
  | ((row: Extract<Row, { kind: K }>, context: ResultsViewContext) => ResultsRowClass);

/** A pending approval, a question, an error or a notice: the user must see it. */
function workEntryNeedsTheUser(entry: WorkLogEntry, context: ResultsViewContext): boolean {
  const item = entry.projectedItem?.item;
  return (
    (item?.type === "approval_request" && context.pendingApprovalRequestIds.has(item.requestId)) ||
    entry.questionAnswer !== undefined ||
    entry.itemType === "user_input_request" ||
    entry.itemType === "error" ||
    entry.tone === "error" ||
    entry.sourceActivityKind === "runtime.error" ||
    entry.itemType === "notification" ||
    entry.itemType === "system_notice"
  );
}

/**
 * Which timeline rows the results view keeps. Every row kind is listed, so a new
 * kind does not compile until someone decides whether it is a result.
 */
const RESULTS_VIEW_ROWS: { readonly [K in RowKind]: ResultsRule<K> } = {
  // The user's messages and every reply of the agent, the final summary included.
  message: "result",
  "assistant-meta": "result",
  "sent-message": "result",
  // Output made for the user to look at or act on.
  "proposed-plan": "result",
  "html-render": "result",
  "mcp-app": "result",
  "worktree-setup": "result",
  // The turn is still running; without it a live turn reads as finished.
  working: "result",
  "hidden-steps": "result",
  work: (row, context) =>
    row.isExpandedToolGroup
      ? "attached"
      : row.groupedEntries.some((entry) => workEntryNeedsTheUser(entry, context)) ||
          toolGroupSummaryKind(row.groupedEntries) === "edit"
        ? "result"
        : "step",
  // A group of file edits is the turn's file-change summary.
  "work-toggle": (row) => (row.summaryKind === "edit" ? "result" : "step"),
  "context-compaction": (row) => (row.failed ? "result" : "step"),
  // Requests for the user, forks and stops stay; subagent cards are activity.
  event: (row) =>
    row.resourceSummary || row.projectedItem.item.type !== "subagent" ? "result" : "step",
  "work-live": "step",
  thinking: "step",
  "turn-fold": "step",
  "attempt-fold": "step",
  "viewed-images": "attached",
};

export function classifyResultsRow(row: Row, context: ResultsViewContext): ResultsRowClass {
  const rule = RESULTS_VIEW_ROWS[row.kind] as ResultsRule<typeof row.kind>;
  return typeof rule === "function" ? rule(row as never, context) : rule;
}

function rowSteps(row: Row): number {
  switch (row.kind) {
    case "work":
      return row.isExpandedToolGroup ? 0 : row.groupedEntries.length;
    case "work-live":
      return row.groupedEntries.length;
    case "work-toggle":
      return row.hiddenCount;
    case "viewed-images":
      return 0;
    default:
      return 1;
  }
}

/** A turn starts at each of the user's messages; rows before the first belong to the thread. */
const THREAD_START_TURN_ID = "thread-start";

/**
 * The results view: each turn keeps its results, and each run of its other rows
 * becomes one `hidden-steps` line. A revealed turn shows every row, under one line
 * that hides them again. `showRowId` (find's match) reveals its turn when the row is hidden.
 */
export function deriveResultsViewRows(
  rows: ReadonlyArray<Row>,
  input: ResultsViewContext & {
    readonly revealedTurnIds: ReadonlySet<string>;
    readonly showRowId?: string | null | undefined;
  },
): Row[] {
  let turnId = THREAD_START_TURN_ID;
  let previousShown = true;
  const classified = rows.map((row) => {
    if (row.kind === "message" && row.message.role === "user") turnId = row.id;
    const rowClass = classifyResultsRow(row, input);
    const shown = rowClass === "attached" ? previousShown : rowClass === "result";
    previousShown = shown;
    return { row, turnId, shown };
  });
  const revealedTurnIds = new Set(input.revealedTurnIds);
  const stepsByTurn = new Map<string, number>();
  for (const { row, turnId, shown } of classified) {
    if (shown) continue;
    if (row.id === input.showRowId) revealedTurnIds.add(turnId);
    stepsByTurn.set(turnId, (stepsByTurn.get(turnId) ?? 0) + rowSteps(row));
  }

  const result: Row[] = [];
  const hiddenLine = (
    turnId: string,
    index: number | "revealed",
    hidden: ReadonlyArray<Row>,
    steps: number,
  ): Row => ({
    kind: "hidden-steps",
    id: `hidden-steps:${turnId}:${index}`,
    createdAt: hidden[0]?.createdAt ?? null,
    historyEndOrdinal: hidden
      .map(timelineRowHistoryEndOrdinal)
      .findLast((ordinal) => ordinal !== undefined),
    turnId,
    steps: Math.max(1, steps),
    revealed: index === "revealed",
  });
  let pending: Row[] = [];
  let pendingTurnId = THREAD_START_TURN_ID;
  let lineIndex = 0;
  const flush = () => {
    if (pending.length === 0) return;
    const steps = pending.reduce((total, row) => total + rowSteps(row), 0);
    result.push(hiddenLine(pendingTurnId, lineIndex, pending, steps));
    lineIndex += 1;
    pending = [];
  };
  const revealLinePlaced = new Set<string>();
  for (const { row, turnId, shown } of classified) {
    if (turnId !== pendingTurnId) {
      flush();
      pendingTurnId = turnId;
      lineIndex = 0;
    }
    if (shown) {
      flush();
      result.push(row);
    } else if (revealedTurnIds.has(turnId)) {
      if (!revealLinePlaced.has(turnId)) {
        revealLinePlaced.add(turnId);
        result.push(hiddenLine(turnId, "revealed", [row], stepsByTurn.get(turnId) ?? 0));
      }
      result.push(row);
    } else {
      pending.push(row);
    }
  }
  flush();
  return result;
}
