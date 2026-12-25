import { toolGroupSummaryKind } from "@t3tools/client-runtime/work-log/presentation";
import { workEntryDisplayIndicatesToolFailure, type WorkLogEntry } from "../../session-logic";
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
    workEntryDisplayIndicatesToolFailure(entry) ||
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
  "home-widget": "result",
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
  // A group of file edits is the turn's file-change summary; a group that ended in a failure
  // is something the user has to know about.
  "work-toggle": (row) => (row.summaryKind === "edit" || row.hasFailure ? "result" : "step"),
  "context-compaction": (row) => (row.failed ? "result" : "step"),
  // Requests for the user, forks and stops stay; subagent cards are activity.
  event: (row) =>
    row.resourceSummary || row.projectedItem.item.type !== "subagent" ? "result" : "step",
  // What the agent is doing right now; without it a long running turn reads as stuck.
  "work-live": (row) => (row.active ? "result" : "step"),
  thinking: "result",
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
 * becomes one `hidden-steps` line. A revealed line shows its own run under it and
 * hides it again on the next click; the rest of the turn stays as it was, so the
 * clicked line does not move. `showRowId` (find's match) reveals the run holding it.
 */
export function deriveResultsViewRows(
  rows: ReadonlyArray<Row>,
  input: ResultsViewContext & {
    readonly revealedLineIds: ReadonlySet<string>;
    readonly showRowId?: string | null | undefined;
  },
): Row[] {
  const result: Row[] = [];
  let turnId = THREAD_START_TURN_ID;
  let lineIndex = 0;
  let previousShown = true;
  let pending: Row[] = [];
  const flush = () => {
    if (pending.length === 0) return;
    const id = `hidden-steps:${turnId}:${lineIndex}`;
    const revealed =
      input.revealedLineIds.has(id) || pending.some((row) => row.id === input.showRowId);
    result.push({
      kind: "hidden-steps",
      id,
      createdAt: pending[0]?.createdAt ?? null,
      historyEndOrdinal: pending
        .map(timelineRowHistoryEndOrdinal)
        .findLast((ordinal) => ordinal !== undefined),
      steps: Math.max(
        1,
        pending.reduce((total, row) => total + rowSteps(row), 0),
      ),
      revealed,
    });
    if (revealed) result.push(...pending);
    lineIndex += 1;
    pending = [];
  };
  for (const row of rows) {
    if (row.kind === "message" && row.message.role === "user") {
      flush();
      turnId = row.id;
      lineIndex = 0;
    }
    const rowClass = classifyResultsRow(row, input);
    const shown: boolean = rowClass === "attached" ? previousShown : rowClass === "result";
    previousShown = shown;
    if (shown) {
      flush();
      result.push(row);
    } else {
      pending.push(row);
    }
  }
  flush();
  return result;
}
