import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeProjectRef } from "@t3tools/client-runtime/environment";
import { threadKey } from "@t3tools/client-runtime/state/entities";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { T, useGT, Var } from "gt-react";
import { ArrowUpLeftIcon, XIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { cn } from "~/lib/utils";

import { ComposerHandleContext } from "../../composerHandleContext";
import { useDiffPanelStore } from "../../diffPanelStore";
import { isElectron } from "../../env";
import type { SideChatParentPanel } from "../../lib/sideChatPane";
import { selectActiveRightPanelSurface, useRightPanelStore } from "../../rightPanelStore";
import { useProject, useQuietThreadShell } from "../../state/entities";
import { useEnvironmentPresentation } from "../../state/presentation";
import { useEnvironmentShellStatus } from "../../state/shell";
import { environmentThreadShells, useEnvironmentThread } from "../../state/threads";
import {
  isThreadRouteSnapshotAuthoritative,
  resolveThreadRouteRenderState,
} from "../../threadRoutes";
import { useThreadPopout } from "../../threadPopoutStore";
import { BackgroundThreadContext } from "../chat/backgroundThread";
import ChatView from "../ChatView";
import { ProjectFavicon } from "../ProjectFavicon";
import { PoppedOutThreadState } from "../ThreadPopoutHost";
import { useOpenThreadFamily, useThreadLoadFailure } from "../ThreadRouteView";
import { ThreadRowLeadingStatus } from "../ThreadStatusIndicators";
import { Button } from "../ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "../ui/empty";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { resolvePaneBody } from "./gridThreadPane.logic";

function PaneNotice(props: { children: ReactNode }) {
  return (
    <Empty className="flex-1">
      <EmptyHeader>
        <EmptyTitle>{props.children}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}

/**
 * A chat in a cell after the first: its own timeline and composer under a slim title bar. The
 * right panel, terminal drawer and full header stay with the main chat.
 */
export function GridThreadPane(props: {
  readonly threadRef: ScopedThreadRef;
  /** The thread the route shows, which already has the first cell. */
  readonly mainRef: ScopedThreadRef | null;
  /** At the top of its column, where the title bar is part of the desktop window's title bar. */
  readonly topRow: boolean;
  readonly onClose: () => void;
  /** Trades places with the main chat, which has the right panel and the terminal. */
  readonly onMakeMain: () => void;
}) {
  const { threadRef, mainRef, topRow, onClose, onMakeMain } = props;
  const gt = useGT();
  const shell = useQuietThreadShell(threadRef);
  const project = useProject(
    shell === null ? null : scopeProjectRef(shell.environmentId, shell.projectId),
  );
  const machine =
    useEnvironmentPresentation(threadRef.environmentId).presentation?.entry.target.label ?? null;
  const bootstrapComplete = isThreadRouteSnapshotAuthoritative(
    useEnvironmentShellStatus(threadRef.environmentId),
  );
  // The shell leaves out an older settled thread, so its own detail says whether it still exists.
  const unlistedDetail = useEnvironmentThread(
    shell === null ? threadRef.environmentId : null,
    shell === null ? threadRef.threadId : null,
  );
  useOpenThreadFamily(threadRef, bootstrapComplete && shell === null);
  const hidden = useAtomValue(environmentThreadShells.hiddenThreadKeysAtom).has(
    threadKey(threadRef),
  );
  const renderState = resolveThreadRouteRenderState({
    bootstrapComplete,
    serverThreadExists: shell !== null,
    serverThreadDeleted: shell?.deletedAt != null,
    unlistedThreadDetail: unlistedDetail,
    draftThreadExists: false,
  });
  const loadFailure = useThreadLoadFailure(
    shell === null ? threadRef : null,
    renderState,
    unlistedDetail.error,
  );
  const poppedOut = useThreadPopout(threadRef) !== undefined;
  const inMainCell = mainRef !== null && scopedThreadKey(mainRef) === scopedThreadKey(threadRef);
  const besideMain = useRightPanelStore((state) => {
    if (mainRef === null || mainRef.environmentId !== threadRef.environmentId) return false;
    const surface = selectActiveRightPanelSurface(state.byThreadKey, mainRef);
    return surface?.kind === "thread" && surface.threadId === threadRef.threadId;
  });
  // A file, diff, pull request or preview the pane's chat opens lands in this thread's right
  // panel, which only the main chat draws; pop-outs hand their thread over the same way.
  const panelKey = scopedThreadKey(threadRef);
  const panelActions = useRightPanelStore(
    (state) => state.userActionRevisionByThreadKey[panelKey] ?? 0,
  );
  const panelOpen = useRightPanelStore((state) => state.byThreadKey[panelKey]?.isOpen === true);
  const [panelActionsAtOpen] = useState(panelActions);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- moves the thread to the main chat when the pane opens something in the right panel
  useEffect(() => {
    if (panelOpen && panelActions !== panelActionsAtOpen && !inMainCell) onMakeMain();
  }, [inMainCell, onMakeMain, panelActions, panelActionsAtOpen, panelOpen]);

  const body = resolvePaneBody({
    renderState,
    listed: shell !== null,
    hiddenByTagFilter: hidden,
    inMainCell,
    besideMain,
    loadFailed: loadFailure !== null,
    poppedOut,
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- empties the cell in the stored layout once its thread is deleted or archived
  useEffect(() => {
    if (body === "gone") onClose();
  }, [body, onClose]);

  if (body === "gone") return null;
  const panel: SideChatParentPanel = {
    hostRef: threadRef,
    openToolDiff: (target) => {
      useDiffPanelStore.getState().selectToolCall(threadRef, target);
      useRightPanelStore.getState().open(threadRef, "diff");
    },
    runShellCommand: onMakeMain,
  };
  return (
    // The attribute is how the main chat's shortcuts know a key was meant for this pane.
    <div
      data-side-chat-pane={threadRef.threadId}
      data-testid="grid-thread-pane"
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <header
        className={cn(
          "flex h-9 shrink-0 items-center gap-1.5 border-b border-border/60 pr-1.5 pl-3",
          // In the window's top row the bar is part of the desktop title bar.
          topRow && isElectron && "drag-region wco:h-(--workspace-topbar-height)",
        )}
      >
        {project ? <ProjectFavicon project={project} className="size-3.5 shrink-0" /> : null}
        {project ? (
          <span className="max-w-32 shrink-0 truncate text-xs text-muted-foreground">
            {project.title}
          </span>
        ) : null}
        {shell && body !== "hidden" ? <ThreadRowLeadingStatus thread={shell} /> : null}
        <h2 className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">
          {body === "hidden" ? null : shell?.title}
        </h2>
        {body === "mainCell" || body === "hidden" ? null : (
          <SharedTooltipTrigger
            render={
              <Button
                variant="ghost-muted"
                size="icon-xs"
                aria-label={gt`Make main`}
                onClick={onMakeMain}
              >
                <ArrowUpLeftIcon />
              </Button>
            }
            label={gt`Make main`}
            side="bottom"
          />
        )}
        <Button
          variant="ghost-muted"
          size="icon-xs"
          aria-label={gt`Close pane`}
          // Clear of the desktop window's own buttons by what the cell says they cover.
          className="wco:mr-(--workspace-native-controls-inset)"
          onClick={onClose}
        >
          <XIcon />
        </Button>
      </header>
      {body === "hidden" ? (
        <PaneNotice>
          <T>A tag filter hides this chat</T>
        </PaneNotice>
      ) : body === "mainCell" ? (
        <PaneNotice>
          <T>This chat is open as the main chat</T>
        </PaneNotice>
      ) : body === "besideMain" ? (
        <PaneNotice>
          <T>This chat is open beside the main chat</T>
        </PaneNotice>
      ) : body === "loadFailed" ? (
        <PaneNotice>
          <T>Could not load this thread</T>
        </PaneNotice>
      ) : body === "waiting" ? (
        <PaneNotice>
          {machine === null ? (
            <T>Waiting for the machine to connect</T>
          ) : (
            <T>
              Waiting for <Var>{machine}</Var>
            </T>
          )}
        </PaneNotice>
      ) : body === "poppedOut" ? (
        <PoppedOutThreadState threadRef={threadRef} />
      ) : (
        <BackgroundThreadContext value>
          <ComposerHandleContext value={null}>
            <ChatView
              environmentId={threadRef.environmentId}
              threadId={threadRef.threadId}
              routeKind="server"
              embedded={panel}
            />
          </ComposerHandleContext>
        </BackgroundThreadContext>
      )}
    </div>
  );
}
