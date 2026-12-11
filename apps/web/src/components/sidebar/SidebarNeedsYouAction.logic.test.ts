import type {
  PendingThreadRequests,
  ThreadPendingApproval,
} from "@t3tools/client-runtime/state/thread-requests";
import { RuntimeRequestId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  NEEDS_YOU_ACTIONS,
  resolveNeedsYouAction,
  resolveNeedsYouWait,
} from "./SidebarNeedsYouAction.logic";

function approval(
  id: string,
  overrides: Partial<ThreadPendingApproval> = {},
): ThreadPendingApproval {
  return {
    requestId: RuntimeRequestId.make(id),
    requestKind: "command",
    createdAt: "2026-03-10T10:00:00.000Z",
    detail: "bun install",
    responseCapability: "live",
    ...overrides,
  };
}

const question = {
  requestId: RuntimeRequestId.make("question"),
  createdAt: "2026-03-10T10:00:00.000Z",
  questions: [],
  responseCapability: "live" as const,
  dismissible: false,
};

function pending(input: Partial<PendingThreadRequests>): PendingThreadRequests {
  return { approvals: [], userInputs: [], ...input };
}

const action = (requests: PendingThreadRequests | null, canOperate = true) =>
  resolveNeedsYouAction({ pending: requests, canOperate }).kind;

describe("NEEDS_YOU_ACTIONS", () => {
  it("gives one click only to a plain approval; every other wait opens the thread", () => {
    expect(NEEDS_YOU_ACTIONS).toEqual({
      approval: "approve",
      flaggedApproval: "open",
      question: "open",
      other: "open",
    });
  });
});

describe("resolveNeedsYouAction", () => {
  it("approves a plain approval, the oldest one first as the chat does", () => {
    const result = resolveNeedsYouAction({
      pending: pending({
        approvals: [
          approval("newer", { createdAt: "2026-03-10T10:05:00.000Z" }),
          approval("older", { createdAt: "2026-03-10T10:00:00.000Z" }),
        ],
      }),
      canOperate: true,
    });
    expect(result).toMatchObject({ kind: "approve", approval: { requestId: "older" } });
  });

  it("approves when the provider's own Approve option has no warning", () => {
    expect(
      action(
        pending({
          approvals: [
            approval("a", {
              options: [
                { decision: "decline", label: "No" },
                { decision: "accept", label: "Yes" },
              ],
            }),
          ],
        }),
      ),
    ).toBe("approve");
  });

  it.each([
    ["the provider can no longer answer", { responseCapability: "not_resumable" as const }],
    [
      "Approve carries a warning",
      { options: [{ decision: "accept" as const, label: "Yes", warning: "Runs as root" }] },
    ],
    ["there is no Approve option", { options: [{ decision: "decline" as const, label: "No" }] }],
    [
      "it widens access",
      {
        fullAccessOverride: {
          reason: "sandbox_unsupported",
        } as unknown as ThreadPendingApproval["fullAccessOverride"],
      },
    ],
    ["it runs push hooks", { pushHooks: {} as unknown as ThreadPendingApproval["pushHooks"] }],
  ])("opens the thread when %s", (_case, overrides) => {
    const requests = pending({ approvals: [approval("a", overrides)] });
    expect(resolveNeedsYouWait(requests).wait).toBe("flaggedApproval");
    expect(action(requests)).toBe("open");
  });

  it("opens the thread without the right to operate its environment", () => {
    expect(action(pending({ approvals: [approval("a")] }), false)).toBe("open");
  });

  it("opens the thread for a question, any other wait, and before its detail loads", () => {
    expect(resolveNeedsYouWait(pending({ userInputs: [question] })).wait).toBe("question");
    expect(action(pending({ userInputs: [question] }))).toBe("open");
    expect(action(pending({}))).toBe("open");
    expect(action(null)).toBe("open");
  });
});
