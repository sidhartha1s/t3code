import type {
  PendingThreadRequests,
  ThreadPendingApproval,
} from "@t3tools/client-runtime/state/thread-requests";

import { derivePendingApprovals } from "../../session-logic";

/** What a Needs-you thread waits for, as far as one button can answer it. */
export type NeedsYouWait =
  /** An approval the chat's Approve button answers in one click. */
  | "approval"
  /** An approval that warns, widens access, pushes, is not a command or file request, is too long to read in the row, or can no longer be answered. */
  | "flaggedApproval"
  /** A question: the answer needs typing or a choice. */
  | "question"
  /** A guest message, a failed run, a plan or a result: it needs reading first. */
  | "other";

export type NeedsYouActionKind = "approve" | "open";

/** Which button a row shows for each wait. Everything without a safe one-click answer opens. */
export const NEEDS_YOU_ACTIONS = {
  approval: "approve",
  flaggedApproval: "open",
  question: "open",
  other: "open",
} as const satisfies Record<NeedsYouWait, NeedsYouActionKind>;

/**
 * The longest request text a sidebar row shows whole (it wraps to about three lines). The user
 * approves from the row without seeing the chat, so a request they cannot read in full opens.
 */
export const ONE_CLICK_APPROVAL_DETAIL_LENGTH = 60;

/** Requests whose whole meaning is their text. Permission and app-access requests name an app and a reason the row has no room for. */
const ONE_CLICK_REQUEST_KINDS: ReadonlySet<ThreadPendingApproval["requestKind"]> = new Set([
  "command",
  "file-read",
  "file-change",
]);

// The chat's Approve button sends the "accept" option, which every approval without provider
// options has. It is one click here only when that option exists without a warning, the
// request asks for nothing beyond itself, and the row shows all of it.
function approvesInOneClick(approval: ThreadPendingApproval): boolean {
  const detail = (approval.detail ?? "").replace(/\s+/g, " ").trim();
  const accept =
    approval.options === undefined
      ? { warning: undefined }
      : approval.options.find((option) => option.decision === "accept");
  return (
    ONE_CLICK_REQUEST_KINDS.has(approval.requestKind) &&
    detail.length > 0 &&
    detail.length <= ONE_CLICK_APPROVAL_DETAIL_LENGTH &&
    approval.responseCapability === "live" &&
    accept !== undefined &&
    accept.warning === undefined &&
    approval.fullAccessOverride === undefined &&
    approval.pushHooks === undefined
  );
}

/** The request the chat answers first, and what kind of wait it is. */
export function resolveNeedsYouWait(pending: PendingThreadRequests | null): {
  readonly wait: NeedsYouWait;
  readonly approval: ThreadPendingApproval | null;
} {
  const approval = derivePendingApprovals(pending?.approvals ?? [])[0] ?? null;
  if (approval !== null) {
    return { wait: approvesInOneClick(approval) ? "approval" : "flaggedApproval", approval };
  }
  return { wait: (pending?.userInputs.length ?? 0) > 0 ? "question" : "other", approval: null };
}

/** The one button a Needs-you row shows. Approving needs the right to operate the environment. */
export function resolveNeedsYouAction(input: {
  readonly pending: PendingThreadRequests | null;
  readonly canOperate: boolean;
}):
  | { readonly kind: "approve"; readonly approval: ThreadPendingApproval }
  | { readonly kind: "open" } {
  const { wait, approval } = resolveNeedsYouWait(input.pending);
  return NEEDS_YOU_ACTIONS[wait] === "approve" && approval !== null && input.canOperate
    ? { kind: "approve", approval }
    : { kind: "open" };
}
