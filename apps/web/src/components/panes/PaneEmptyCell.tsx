import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import type { ComponentProps } from "react";

import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { useStableCallback } from "../../hooks/useStableCallback";
import { isOnScreen } from "../../paneLayout.logic";
import { usePaneLayoutStore } from "../../paneLayoutStore";
import {
  useDelegatedUnderParent,
  useQuietThreadShells,
  useThreadShell,
} from "../../state/entities";
import { useEnvironmentMachines } from "../../state/environments";
import { useUiStateStore } from "../../uiStateStore";
import { useSidebarLookups } from "../Sidebar";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { resolveSidebarRowLayout } from "../sidebar/sidebarRowLayout";
import { SidebarThreadRow, type SidebarProviderEntry } from "../sidebar/SidebarThreadRow";
import { selectPaneCandidates } from "./paneEmptyCell.logic";
import { PaneTitleBar } from "./PaneTitleBar";

type RowProps = ComponentProps<typeof SidebarThreadRow>;

const EMPTY_PROVIDER_ENTRIES: ReadonlyMap<string, SidebarProviderEntry> = new Map();
const noop = () => {};
const neverOpensPullRequestsInRightPanel = () => false;

/**
 * What a cell without a chat shows: how to fill it, and the chats most likely wanted there, drawn
 * as the sidebar draws them so each is recognisable by project, status and time.
 */
export function PaneEmptyCell(props: {
  /** The thread the route shows, which already has the first cell. */
  readonly mainRef: ScopedThreadRef | null;
  readonly onPick: (threadRef: ScopedThreadRef) => void;
  readonly topRow: boolean;
  /** Gives the cell up, so the panes around it take its space. */
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const { mainRef } = props;
  const layout = usePaneLayoutStore((state) => state.layout);
  const excludedEnvironmentIds = new Set(
    useUiStateStore((state) => state.sidebarExcludedEnvironmentIds),
  );
  const lookups = useSidebarLookups(excludedEnvironmentIds);
  const delegatedUnderParent = useDelegatedUnderParent();
  const environmentMachineById = useEnvironmentMachines();
  const threads = useQuietThreadShells().filter(
    (thread) => !excludedEnvironmentIds.has(thread.environmentId),
  );
  const now = useNowMinute();
  const localLastVisitedAtById = useUiStateStore((state) => state.threadLastVisitedAtById);
  const timestampFormat = useClientSettings((settings) => settings.timestampFormat);
  const rowLayout = resolveSidebarRowLayout(
    useClientSettings((settings) => settings.sidebarRowLayout),
  );
  // Stable, so the memoized rows skip this cell's re-renders as the sidebar's rows do.
  const pick = useStableCallback((_event: unknown, threadRef: ScopedThreadRef) =>
    props.onPick(threadRef),
  );
  const pickActivated = useStableCallback((threadRef: ScopedThreadRef) => props.onPick(threadRef));
  const candidates = selectPaneCandidates({
    threads,
    now,
    delegatedUnderParent,
    lastVisitedAt: (thread) =>
      resolveThreadLastVisitedAt(
        thread.lastVisitedAt,
        localLastVisitedAtById[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
      ),
    isOnScreen: (thread) =>
      isOnScreen(layout, scopeThreadRef(thread.environmentId, thread.id), mainRef),
  });
  const lists = [
    {
      id: "needs-you",
      label: gt({ context: "sidebar section: threads that wait on the user" })`Needs you`,
      threads: candidates.needsYou,
    },
    {
      id: "moving",
      label: gt({ context: "sidebar dock: threads at work in every project" })`Moving`,
      threads: candidates.moving,
    },
  ].filter((list) => list.threads.length > 0);

  const row = (thread: EnvironmentThreadShell) => {
    const projectKey = `${thread.environmentId}:${thread.projectId}` as const;
    return (
      <CandidateRow
        key={scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))}
        thread={thread}
        variant="card"
        layout={rowLayout}
        variantAction="settle"
        // The sidebar's rows triage; a row here only fills the cell.
        settlementSupported={false}
        snoozeSupported={false}
        pinningSupported={false}
        multiplePullRequestsSupported={lookups.serverConfigs.has(thread.environmentId)}
        isPinned={thread.pinnedAt != null}
        dropVerb={null}
        dragOverPinned={false}
        sweepAction={null}
        snoozedUntil={null}
        wokeAt={null}
        isActive={false}
        isRouteThread={false}
        readOpensPullRequestsInRightPanel={neverOpensPullRequestsInRightPanel}
        jumpLabel={null}
        environmentLabel={lookups.environmentLabelById.get(thread.environmentId) ?? null}
        environmentMachine={environmentMachineById.get(thread.environmentId) ?? "server"}
        project={lookups.projectByKey.get(projectKey) ?? null}
        projectIconFallbacks={lookups.projectIconFallbacksByKey.get(projectKey)}
        projectDisplayName={lookups.projectDisplayNameByKey.get(projectKey) ?? null}
        providerEntryByInstanceId={
          lookups.providerEntriesByEnvironment.get(thread.environmentId) ?? EMPTY_PROVIDER_ENTRIES
        }
        timestampFormat={timestampFormat}
        onThreadClick={pick}
        onThreadActivate={pickActivated}
        onStartRename={noop}
        onRenameTitleChange={noop}
        onCommitRename={noop}
        onCancelRename={noop}
        isRenaming={false}
        renamingTitle=""
        onContextMenu={noop}
        onSettle={noop}
        onActionSweepStart={noop}
        onUnsettle={noop}
        onSnooze={noop}
        onUnsnooze={noop}
        onUnpin={noop}
        onAcknowledgeWoke={noop}
      />
    );
  };

  return (
    <div data-testid="pane-empty-cell" className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PaneTitleBar topRow={props.topRow} onClose={props.onClose} />
      <div className="scrollbar-gutter-both flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4 py-6">
        <div className="my-auto flex w-full max-w-sm flex-col gap-4">
          <p className="text-center text-sm text-muted-foreground">
            {lists.length > 0 ? (
              <T>Right-click a chat in the sidebar and choose Open in pane, or pick one here.</T>
            ) : (
              <T>Right-click a chat in the sidebar and choose Open in pane.</T>
            )}
          </p>
          {lists.map((list) => (
            <section key={list.id} aria-label={list.label} className="flex flex-col gap-1">
              <h3 className="px-2 text-xs font-medium text-muted-foreground">{list.label}</h3>
              <ul className="flex flex-col gap-px">{list.threads.map(row)}</ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

// The list is chosen from quiet shells; the row reads the live one, as the sidebar's rows do.
function CandidateRow(props: RowProps) {
  const liveThread = useThreadShell(scopeThreadRef(props.thread.environmentId, props.thread.id));
  return <SidebarThreadRow {...props} thread={liveThread ?? props.thread} />;
}
