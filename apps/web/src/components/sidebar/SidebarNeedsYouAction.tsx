import { useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  AuthOrchestrationOperateScope,
  type RuntimeRequestId,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";

import { m } from "~/i18n/messages";
import { cn } from "~/lib/utils";
import { useEnvironmentScope } from "../../state/session";
import { environmentThreadDetails, threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { toastManager } from "../ui/toast";
import { resolveNeedsYouAction } from "./SidebarNeedsYouAction.logic";

// Inside the row, whose click and Enter open the thread and whose pointerdown starts a drag.
const keepInButton = (event: MouseEvent | PointerEvent) => event.stopPropagation();
// Only the keys that press a button; shortcuts such as Alt+J still reach the window.
const keepPressInButton = (event: KeyboardEvent) => {
  if (event.key === "Enter" || event.key === " ") event.stopPropagation();
};

/**
 * The one button that resolves what a Needs-you thread waits for: Approve sends the decision the
 * chat's Approve button sends, and everything else opens the thread.
 */
export function SidebarNeedsYouAction(props: {
  threadRef: ScopedThreadRef;
  onOpen: (threadRef: ScopedThreadRef) => void;
}) {
  const gt = useGT();
  const { threadRef } = props;
  const pending = useAtomValue(environmentThreadDetails.pendingRequestsAtom(threadRef));
  const canOperate = useEnvironmentScope(threadRef.environmentId, AuthOrchestrationOperateScope);
  const respondToApproval = useOrchestrationCommand(threadEnvironment.respondToApproval, {
    reportFailure: false,
  });
  const [responding, setResponding] = useState(false);
  const action = resolveNeedsYouAction({ pending, canOperate });

  const approve = async (requestId: RuntimeRequestId) => {
    setResponding(true);
    const result = await respondToApproval({
      environmentId: threadRef.environmentId,
      input: { threadId: threadRef.threadId, requestId, decision: "accept" },
    });
    setResponding(false);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: gt`Failed to submit approval decision.`,
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
  };

  const className =
    "inline-flex h-5 shrink-0 cursor-pointer items-center rounded-md px-1.5 text-xs font-medium disabled:cursor-default disabled:opacity-60";
  return action.kind === "approve" ? (
    <button
      type="button"
      data-testid="sidebar-needs-you-action"
      disabled={responding}
      aria-label={gt`Approve: ${{ detail: action.approval.detail ?? "" }}`}
      className={cn(className, "bg-primary text-primary-foreground hover:bg-primary/90")}
      onKeyDown={keepPressInButton}
      onPointerDown={keepInButton}
      onClick={(event) => {
        keepInButton(event);
        void approve(action.approval.requestId);
      }}
    >
      {gt({ context: "verb, response to an approval request" })`Approve`}
    </button>
  ) : (
    <button
      type="button"
      data-testid="sidebar-needs-you-action"
      aria-label={gt`Open thread`}
      className={cn(className, "border border-border text-muted-foreground hover:text-foreground")}
      onKeyDown={keepPressInButton}
      onPointerDown={keepInButton}
      onClick={(event) => {
        keepInButton(event);
        props.onOpen(threadRef);
      }}
    >
      <T>Open</T>
    </button>
  );
}
