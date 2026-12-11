import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentLookup } from "@t3tools/client-runtime/state/thread-list";
import type { ContextMenuSource, ScopedThreadRef } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { useId } from "react";
import { useGT } from "gt-react";
import { ChevronDownIcon, ChevronUpIcon, CircleDashedIcon } from "lucide-react";

import { contextMenuSourceOf, openContextMenuFromKeyboard } from "../../contextMenuSource";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useStableCallback } from "../../hooks/useStableCallback";
import { resolveWorkingStartedAt } from "../Sidebar.logic";
import { startThreadContextDrag } from "../chat/threadContextDrag";
import { SidebarGroup, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "../ui/sidebar";
import { selectMovingThreads } from "./SidebarMovingDock.logic";
import { WorkingDuration } from "./SidebarThreadRow";

const EXPANDED_KEY = "t3code:sidebar:moving-expanded";
const VISIBLE_COUNT = 3;

type OpenContextMenu = (
  threadRef: ScopedThreadRef,
  position: { x: number; y: number },
  source: ContextMenuSource,
) => void;

/**
 * Work in flight in every project and on every connected machine, pinned above the footer so it
 * stays in view while the list scrolls.
 */
export function SidebarMovingDock(props: {
  threads: readonly EnvironmentThreadShell[];
  now: string;
  delegatedUnderParent: ReadonlySet<string>;
  environments: EnvironmentLookup;
  routeThreadKey: string | null;
  /** Undefined while only one machine is connected, so rows leave the machine out. */
  environmentLabelOf: ((thread: EnvironmentThreadShell) => string | null) | undefined;
  onThreadActivate: (threadRef: ScopedThreadRef) => void;
  onContextMenu: OpenContextMenu;
}) {
  const gt = useGT();
  const headingId = useId();
  const [expanded, setExpanded] = useLocalStorage(EXPANDED_KEY, false, Schema.Boolean);
  // Stable, so the rows skip the Sidebar's re-renders.
  const openThread = useStableCallback((threadRef: ScopedThreadRef) =>
    props.onThreadActivate(threadRef),
  );
  const threads = selectMovingThreads(props);
  if (threads.length === 0) return null;
  const shown = expanded ? threads : threads.slice(0, VISIBLE_COUNT);
  const hiddenCount = threads.length - shown.length;

  return (
    // Capped so an expanded dock scrolls inside itself instead of squeezing the list and footer.
    <SidebarGroup className="max-h-[40svh] min-h-0 shrink-0" data-testid="sidebar-moving-dock">
      <div className="flex h-6 shrink-0 items-center gap-2 px-2 text-xs font-medium text-sidebar-muted-foreground">
        <span id={headingId} className="min-w-0 flex-1 truncate">
          {gt({ context: "sidebar dock: threads at work in every project" })`Moving`}
        </span>
        <span className="font-normal tabular-nums">{threads.length}</span>
      </div>
      <SidebarMenu aria-labelledby={headingId} className="min-h-0 overflow-y-auto">
        {shown.map((thread) => {
          const threadKey = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
          return (
            <MovingDockItem
              key={threadKey}
              thread={thread}
              environmentLabel={props.environmentLabelOf?.(thread) ?? null}
              isActive={props.routeThreadKey === threadKey}
              onOpen={openThread}
              onContextMenu={props.onContextMenu}
            />
          );
        })}
        {threads.length > VISIBLE_COUNT ? (
          <SidebarMenuItem>
            <SidebarMenuButton
              size="sm"
              data-testid="sidebar-moving-dock-toggle"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? <ChevronUpIcon /> : <ChevronDownIcon />}
              <span>{expanded ? gt`Show fewer` : gt`Show ${{ count: hiddenCount }} more`}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        ) : null}
      </SidebarMenu>
    </SidebarGroup>
  );
}

function MovingDockItem(props: {
  thread: EnvironmentThreadShell;
  environmentLabel: string | null;
  isActive: boolean;
  onOpen: (threadRef: ScopedThreadRef) => void;
  onContextMenu: OpenContextMenu;
}) {
  const { thread } = props;
  const threadRef = scopeThreadRef(thread.environmentId, thread.id);
  const startedAt = resolveWorkingStartedAt(thread);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        size="sm"
        isActive={props.isActive}
        data-testid="sidebar-moving-dock-item"
        onClick={() => props.onOpen(threadRef)}
        onPointerDown={(event) =>
          startThreadContextDrag(event.nativeEvent, threadRef, thread.title)
        }
        onKeyDown={openContextMenuFromKeyboard}
        onContextMenu={(event) => {
          event.preventDefault();
          props.onContextMenu(
            threadRef,
            { x: event.clientX, y: event.clientY },
            contextMenuSourceOf(event),
          );
        }}
      >
        <span className="inline-flex shrink-0 text-info-foreground">
          <CircleDashedIcon aria-hidden className="size-3.5" />
        </span>
        <span className="min-w-0 flex-1 truncate text-sidebar-foreground">{thread.title}</span>
        <span className="flex shrink-0 items-center gap-1 font-normal tabular-nums">
          {props.environmentLabel === null ? null : (
            <span className="max-w-20 truncate">{props.environmentLabel}</span>
          )}
          {props.environmentLabel !== null && startedAt !== null ? (
            <span aria-hidden>·</span>
          ) : null}
          <WorkingDuration environmentId={thread.environmentId} startedAt={startedAt} />
        </span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
