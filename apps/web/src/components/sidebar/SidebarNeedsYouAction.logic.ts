import type {
  PendingThreadRequests,
  ThreadPendingApproval,
} from "@t3tools/client-runtime/state/thread-requests";

import { derivePendingApprovals } from "../../session-logic";

/** What a Needs-you thread waits for, as far as one button can answer it. */
export type NeedsYouWait =
  /** An approval the chat's Approve button answers in one click. */
  | "approval"
  /** An approval that warns, widens access, pushes, or can no longer be answered. */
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

// The chat's Approve button sends the "accept" option, which every approval without provider
// options has. It is one click here only when that option exists without a warning and the
// request asks for nothing beyond itself.
function approvesInOneClick(approval: ThreadPendingApproval): boolean {
  const accept =
    approval.options === undefined
      ? { warning: undefined }
      : approval.options.find((option) => option.decision === "accept");
  return (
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
