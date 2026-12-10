import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentLookup } from "@t3tools/client-runtime/state/thread-list";
import { threadWokeAt } from "@t3tools/client-runtime/state/thread-settled";
import type { EnvironmentId, EnvironmentMachineKind } from "@t3tools/contracts";
import { useAtomValue } from "@effect/atom-react";
import { useGT } from "gt-react";
import * as Schema from "effect/Schema";
import { memo, type ComponentProps, type PointerEvent as ReactPointerEvent } from "react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useStableCallback } from "../../hooks/useStableCallback";
import { shortcutLabelForCommand } from "../../keybindings";
import { attachSidebarTree } from "../../lib/sidebarTree";
import { useThreadShell } from "../../state/entities";
import { primaryServerKeybindingsAtom } from "../../state/server";
import { useUiStateStore } from "../../uiStateStore";
import { startThreadContextDrag } from "../chat/threadContextDrag";
import { CollapsibleSectionHeader } from "../ui/collapsible-section-header";
import { SidebarGroup } from "../ui/sidebar";
import { needsYouLastVisitedAt, selectNeedsYouThreads } from "./SidebarNeedsYou.logic";
import { SidebarNeedsYouAction } from "./SidebarNeedsYouAction";
import { SidebarNeedsYouPreview } from "./SidebarNeedsYouPreview";
import { SidebarThreadRow, type SidebarProviderEntry } from "./SidebarThreadRow";

type RowProps = ComponentProps<typeof SidebarThreadRow>;

const EXPANDED_KEY = "t3code:sidebar:needs-you-expanded";
const SHELF_ROW = "shelf:needs-you";
const EMPTY_PROVIDER_ENTRIES: ReadonlyMap<string, SidebarProviderEntry> = new Map();
const noop = () => {};

/**
 * Threads in every project that wait on the user, above the scoped list. Rows act on their
 * own thread: renaming, multi-select and sweeps stay with the main list, which owns that state.
 */
export function SidebarNeedsYou(props: {
  threads: readonly EnvironmentThreadShell[];
  now: string;
  delegatedUnderParent: ReadonlySet<string>;
  environments: EnvironmentLookup;
  routeRowThreadKey: string | null;
  routeThreadKey: string | null;
  layout: RowProps["layout"];
  timestampFormat: RowProps["timestampFormat"];
  readOpensPullRequestsInRightPanel: RowProps["readOpensPullRequestsInRightPanel"];
  projectByKey: ReadonlyMap<string, EnvironmentProject>;
  projectIconFallbacksByKey: ReadonlyMap<string, ReadonlyArray<EnvironmentProject>>;
  projectDisplayNameByKey: ReadonlyMap<string, string>;
  environmentLabelById: ReadonlyMap<EnvironmentId, string>;
  environmentMachineById: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>;
  providerEntriesByEnvironment: ReadonlyMap<string, ReadonlyMap<string, SidebarProviderEntry>>;
  onThreadActivate: RowProps["onThreadActivate"];
  onContextMenu: RowProps["onContextMenu"];
  onSettle: RowProps["onSettle"];
  onSnooze: RowProps["onSnooze"];
  onUnpin: RowProps["onUnpin"];
  onAcknowledgeWoke: RowProps["onAcknowledgeWoke"];
  onFileDropThreads: RowProps["onFileDropThreads"];
}) {
  const gt = useGT();
  const [expanded, setExpanded] = useLocalStorage(EXPANDED_KEY, true, Schema.Boolean);
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const stepShortcutHint = [
    shortcutLabelForCommand(keybindings, "deck.needsYou.next"),
    shortcutLabelForCommand(keybindings, "deck.needsYou.previous"),
  ]
    .filter((label) => label !== null)
    .join(" / ");
  // Stable, so the memoized rows skip Sidebar re-renders like the main list's rows do.
  const openThread = useStableCallback(
    (_event: unknown, threadRef: Parameters<RowProps["onThreadActivate"]>[0]) =>
      props.onThreadActivate(threadRef),
  );
  const threads = selectNeedsYouThreads({
    threads: props.threads,
    now: props.now,
    delegatedUnderParent: props.delegatedUnderParent,
    environments: props.environments,
    lastVisitedAt: needsYouLastVisitedAt(localLastVisitedAtById),
  });
  if (threads.length === 0) return null;

  return (
    <SidebarGroup role="presentation">
      <div ref={attachSidebarTree} data-testid="sidebar-needs-you" className="flex flex-col">
        <CollapsibleSectionHeader
          data-sidebar-row={SHELF_ROW}
          data-testid="sidebar-needs-you-toggle"
          expanded={expanded}
          tone="emphasized"
          onClick={() => setExpanded((value) => !value)}
          accessory={
            <>
              {stepShortcutHint ? (
                <span
                  data-testid="sidebar-needs-you-shortcut"
                  className="shrink-0 text-3xs leading-4 font-normal text-sidebar-muted-foreground/70"
                >
                  {stepShortcutHint}
                </span>
              ) : null}
              <span className="rounded-full bg-warning/15 px-1.5 text-3xs leading-4 font-semibold tabular-nums text-warning-foreground">
                {threads.length}
              </span>
            </>
          }
        >
          {gt({ context: "sidebar section: threads that wait on the user" })`Needs you`}
        </CollapsibleSectionHeader>
        {expanded ? (
          <ul role="presentation" className="flex flex-col gap-px">
            {threads.map((thread) => {
              const threadKey = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
              const projectKey = `${thread.environmentId}:${thread.projectId}`;
              const supported = props.environments.has(thread.environmentId);
              return (
                <NeedsYouRow
                  key={threadKey}
                  thread={thread}
                  variant="card"
                  layout={props.layout}
                  navigationParent={SHELF_ROW}
                  variantAction="settle"
                  settlementSupported={supported}
                  snoozeSupported={supported}
                  pinningSupported={supported}
                  multiplePullRequestsSupported={supported}
                  isPinned={thread.pinnedAt != null}
                  dropVerb={null}
                  dragOverPinned={false}
                  sweepAction={null}
                  snoozeWakeLabelText={null}
                  wokeAt={threadWokeAt(thread, { now: props.now })}
                  isActive={props.routeRowThreadKey === threadKey}
                  isRouteThread={props.routeThreadKey === threadKey}
                  readOpensPullRequestsInRightPanel={props.readOpensPullRequestsInRightPanel}
                  jumpLabel={null}
                  environmentLabel={props.environmentLabelById.get(thread.environmentId) ?? null}
                  environmentMachine={
                    props.environmentMachineById.get(thread.environmentId) ?? "server"
                  }
                  project={props.projectByKey.get(projectKey) ?? null}
                  projectIconFallbacks={props.projectIconFallbacksByKey.get(projectKey)}
                  projectDisplayName={props.projectDisplayNameByKey.get(projectKey) ?? null}
                  providerEntryByInstanceId={
                    props.providerEntriesByEnvironment.get(thread.environmentId) ??
                    EMPTY_PROVIDER_ENTRIES
                  }
                  timestampFormat={props.timestampFormat}
                  onThreadClick={openThread}
                  onThreadActivate={props.onThreadActivate}
                  onStartRename={noop}
                  onRenameTitleChange={noop}
                  onCommitRename={noop}
                  onCancelRename={noop}
                  isRenaming={false}
                  renamingTitle=""
                  onContextMenu={props.onContextMenu}
                  onSettle={props.onSettle}
                  onActionSweepStart={noop}
                  onUnsettle={noop}
                  onSnooze={props.onSnooze}
                  onUnsnooze={noop}
                  onUnpin={props.onUnpin}
                  onAcknowledgeWoke={props.onAcknowledgeWoke}
                  onFileDropThreads={props.onFileDropThreads}
                />
              );
            })}
          </ul>
        ) : null}
      </div>
    </SidebarGroup>
  );
}

// The list is chosen from quiet shells; the row reads the live one, as the main list's rows do.
// Memoized: the footer is a new element each render, so the row's own memo cannot skip it.
const NeedsYouRow = memo(function NeedsYouRow(props: RowProps) {
  const threadRef = scopeThreadRef(props.thread.environmentId, props.thread.id);
  const thread = useThreadShell(threadRef) ?? props.thread;
  const runError =
    thread.latestRun?.status === "failed" ? (thread.runtime?.lastError ?? null) : null;
  // Not sortable here: a drag only leaves the list, onto the composer or beside the chat.
  const sortable = {
    listeners: {
      onPointerDown: (event: ReactPointerEvent) =>
        startThreadContextDrag(event.nativeEvent, threadRef, thread.title),
    },
    setNodeRef: noop,
    transform: null,
    transition: undefined,
    isDragging: false,
  };
  return (
    <SidebarThreadRow
      {...props}
      thread={thread}
      sortable={sortable}
      footer={
        <>
          <SidebarNeedsYouPreview threadRef={threadRef} runError={runError} />
          <SidebarNeedsYouAction threadRef={threadRef} onOpen={props.onThreadActivate} />
        </>
      }
    />
  );
});
