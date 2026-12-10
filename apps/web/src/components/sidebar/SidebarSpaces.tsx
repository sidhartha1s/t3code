import type { ContextMenuItem, SidebarSpace, SidebarSpaceSection } from "@t3tools/contracts";
import { settlePromise } from "@t3tools/client-runtime/state/runtime";
import { useGT } from "gt-react";
import { EllipsisIcon, LayersIcon, PlusIcon } from "lucide-react";
import { useRef, useState, type MouseEvent, type ReactNode } from "react";

import { contextMenuSourceOf } from "../../contextMenuSource";
import { usePrimarySettings, useUpdatePrimarySettings } from "../../hooks/useSettings";
import { cn, randomUUID } from "../../lib/utils";
import { readLocalApi } from "../../localApi";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import {
  addGroupToSpace,
  addSection,
  addSpace,
  isSpaceScopeActive,
  moveSection,
  moveSpace,
  moveSpaceToSection,
  physicalKeysOf,
  removeGroupFromSpace,
  removeSection,
  removeSpace,
  renameSection,
  renameSpace,
  resolveSpaceScopeKeys,
  setSpaceIcon,
  spaceHasGroup,
} from "../../sidebarSpaces.logic";
import { SidebarInput } from "../ui/sidebar";

type Sections = readonly SidebarSpaceSection[];
type Editing =
  | { kind: "new-section" }
  | { kind: "section"; id: string }
  | { kind: "space"; id: string }
  | { kind: "icon"; id: string };

const EMPTY_SECTIONS: Sections = [];

async function pickFromMenu(event: MouseEvent, items: readonly ContextMenuItem[]) {
  event.preventDefault();
  const api = readLocalApi();
  if (!api || items.length === 0) return null;
  const clicked = await settlePromise(() =>
    api.contextMenu.show(items, { x: event.clientX, y: event.clientY }, contextMenuSourceOf(event)),
  );
  return clicked._tag === "Success" ? clicked.value : null;
}

function InlineNameInput(props: {
  initial: string;
  placeholder: string;
  onCommit: (value: string) => void;
  onCancel: () => void;
}) {
  // Enter and Escape unmount the input, and removal can still fire blur; settle once.
  const settled = useRef(false);
  const settle = (action: () => void) => {
    if (settled.current) return;
    settled.current = true;
    action();
  };
  return (
    <SidebarInput
      autoFocus
      defaultValue={props.initial}
      placeholder={props.placeholder}
      onBlur={(event) => {
        const value = event.currentTarget.value;
        settle(() => props.onCommit(value));
      }}
      onKeyDown={(event) => {
        const value = event.currentTarget.value;
        if (event.key === "Enter") settle(() => props.onCommit(value));
        if (event.key === "Escape") settle(props.onCancel);
      }}
    />
  );
}

function HoverIconButton(props: {
  label: string;
  onClick: (event: MouseEvent) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={props.label}
      onClick={props.onClick}
      className="flex size-5 shrink-0 items-center justify-center rounded-sm text-sidebar-muted-foreground opacity-0 group-hover/space-row:opacity-100 hover:bg-sidebar-row-hover hover:text-sidebar-foreground focus-visible:opacity-100"
    >
      {props.children}
    </button>
  );
}

export function SidebarSpaces(props: {
  projectGroups: readonly SidebarProjectSnapshot[];
  projectScopeKeys: readonly string[];
  onSetProjectScopeKeys: (keys: readonly string[]) => void;
}) {
  const gt = useGT();
  const sections =
    usePrimarySettings((settings) => settings.sidebarSpaceSections) ?? EMPTY_SECTIONS;
  const updateSettings = useUpdatePrimarySettings();
  const [editing, setEditing] = useState<Editing | null>(null);
  const save = (next: Sections) => updateSettings({ sidebarSpaceSections: [...next] });
  const groupByKey = new Map(props.projectGroups.map((group) => [group.projectKey, group]));
  const projectItems = (prefix: string, groups: readonly SidebarProjectSnapshot[]) =>
    groups.map((group) => ({ id: `${prefix}${group.projectKey}`, label: group.displayName }));

  const commitEdit = (value: string) => {
    if (!editing) return;
    if (editing.kind === "new-section") {
      save(addSection(sections, { id: randomUUID(), name: value }));
    } else if (editing.kind === "section") {
      save(renameSection(sections, editing.id, value));
    } else if (editing.kind === "space") {
      save(renameSpace(sections, editing.id, value));
    } else {
      save(setSpaceIcon(sections, editing.id, value));
    }
    setEditing(null);
  };

  const openSectionAddMenu = async (event: MouseEvent, section: SidebarSpaceSection) => {
    const picked = await pickFromMenu(event, [
      { id: "header", label: gt`Add a project as a space`, header: true },
      ...projectItems("new:", props.projectGroups),
    ]);
    const group = picked?.startsWith("new:") ? groupByKey.get(picked.slice(4)) : undefined;
    if (!group) return;
    const space: SidebarSpace = {
      id: randomUUID(),
      name: group.displayName,
      projectKeys: physicalKeysOf(group),
    };
    save(addSpace(sections, section.id, space));
  };

  const openSectionMenu = async (event: MouseEvent, section: SidebarSpaceSection) => {
    const picked = await pickFromMenu(event, [
      { id: "rename", label: gt`Rename section` },
      { id: "up", label: gt`Move up` },
      { id: "down", label: gt`Move down` },
      {
        id: "remove",
        label: gt`Remove section from sidebar`,
        destructive: true,
        separatorBefore: true,
      },
    ]);
    if (picked === "rename") setEditing({ kind: "section", id: section.id });
    if (picked === "up" || picked === "down") {
      save(moveSection(sections, section.id, picked === "up" ? -1 : 1));
    }
    if (picked === "remove") save(removeSection(sections, section.id));
  };

  const openSpaceMenu = async (
    event: MouseEvent,
    section: SidebarSpaceSection,
    space: SidebarSpace,
  ) => {
    const inSpace = props.projectGroups.filter((group) => spaceHasGroup(space, group));
    const notInSpace = props.projectGroups.filter((group) => !spaceHasGroup(space, group));
    const otherSections = sections.filter((candidate) => candidate.id !== section.id);
    const picked = await pickFromMenu(event, [
      { id: "rename", label: gt`Rename` },
      { id: "icon", label: gt`Change icon` },
      ...(notInSpace.length > 0
        ? [{ id: "add", label: gt`Add project`, children: projectItems("add:", notInSpace) }]
        : []),
      ...(inSpace.length > 1
        ? [{ id: "drop", label: gt`Remove project`, children: projectItems("drop:", inSpace) }]
        : []),
      ...(otherSections.length > 0
        ? [
            {
              id: "to",
              label: gt`Move to section`,
              children: otherSections.map((target) => ({
                id: `to:${target.id}`,
                label: target.name,
              })),
            },
          ]
        : []),
      { id: "up", label: gt`Move up` },
      { id: "down", label: gt`Move down` },
      { id: "remove", label: gt`Remove from sidebar`, destructive: true, separatorBefore: true },
    ]);
    if (!picked) return;
    if (picked === "rename") setEditing({ kind: "space", id: space.id });
    else if (picked === "icon") setEditing({ kind: "icon", id: space.id });
    else if (picked === "up" || picked === "down") {
      save(moveSpace(sections, space.id, picked === "up" ? -1 : 1));
    } else if (picked === "remove") save(removeSpace(sections, space.id));
    else if (picked.startsWith("to:"))
      save(moveSpaceToSection(sections, space.id, picked.slice(3)));
    else {
      const group = groupByKey.get(picked.slice(picked.indexOf(":") + 1));
      if (!group) return;
      save(
        picked.startsWith("add:")
          ? addGroupToSpace(sections, space.id, group)
          : removeGroupFromSpace(sections, space.id, group),
      );
    }
  };

  return (
    <div className="flex flex-col gap-0.5 px-0.5 pb-2" data-testid="sidebar-spaces">
      {sections.map((section) => (
        <div key={section.id} className="flex flex-col">
          {editing?.kind === "section" && editing.id === section.id ? (
            <InlineNameInput
              initial={section.name}
              placeholder={gt`Section name`}
              onCommit={commitEdit}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <div
              className="group/space-row flex h-7 items-center gap-1 px-2 text-xs font-medium text-sidebar-muted-foreground"
              onContextMenu={(event) => void openSectionMenu(event, section)}
            >
              <span className="min-w-0 truncate">{section.name}</span>
              <span aria-hidden className="h-px min-w-2 flex-1 bg-sidebar-border/50" />
              <HoverIconButton
                label={gt`Section options`}
                onClick={(event) => void openSectionMenu(event, section)}
              >
                <EllipsisIcon className="size-3.5" />
              </HoverIconButton>
              <button
                type="button"
                aria-label={gt`Add space to ${section.name}`}
                onClick={(event) => void openSectionAddMenu(event, section)}
                className="flex size-5 shrink-0 items-center justify-center rounded-sm text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
              >
                <PlusIcon className="size-3.5" />
              </button>
            </div>
          )}
          {section.spaces.map((space) => {
            const scopeKeys = resolveSpaceScopeKeys(space, props.projectGroups);
            const active = isSpaceScopeActive(scopeKeys, props.projectScopeKeys);
            if (
              (editing?.kind === "space" || editing?.kind === "icon") &&
              editing.id === space.id
            ) {
              return (
                <InlineNameInput
                  key={space.id}
                  initial={editing.kind === "space" ? space.name : (space.icon ?? "")}
                  placeholder={editing.kind === "space" ? gt`Space name` : gt`Emoji or letter`}
                  onCommit={commitEdit}
                  onCancel={() => setEditing(null)}
                />
              );
            }
            return (
              <div
                key={space.id}
                className={cn(
                  "group/space-row flex h-8 items-center gap-1 rounded-(--control-radius) pe-1 hover:bg-sidebar-row-hover",
                  active &&
                    "bg-sidebar-row-active light:ring-1 light:ring-inset light:ring-sidebar-border/70",
                )}
                onContextMenu={(event) => void openSpaceMenu(event, section, space)}
              >
                <button
                  type="button"
                  data-testid="sidebar-space"
                  aria-pressed={active}
                  disabled={scopeKeys.length === 0}
                  onClick={() => props.onSetProjectScopeKeys(active ? [] : scopeKeys)}
                  className="flex h-full min-w-0 flex-1 items-center gap-2.5 px-(--sidebar-row-content-inset) text-left text-sm text-sidebar-foreground outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-50"
                >
                  <span
                    aria-hidden
                    className="flex size-4 shrink-0 items-center justify-center text-xs"
                  >
                    {space.icon ?? (
                      <LayersIcon className="size-3.5 text-sidebar-muted-foreground" />
                    )}
                  </span>
                  <span className={cn("min-w-0 truncate", active && "font-medium")}>
                    {space.name}
                  </span>
                </button>
                <HoverIconButton
                  label={gt`Space options`}
                  onClick={(event) => void openSpaceMenu(event, section, space)}
                >
                  <EllipsisIcon className="size-3.5" />
                </HoverIconButton>
              </div>
            );
          })}
        </div>
      ))}
      {editing?.kind === "new-section" ? (
        <InlineNameInput
          initial=""
          placeholder={gt`Section name`}
          onCommit={commitEdit}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditing({ kind: "new-section" })}
          className="flex h-7 items-center gap-1.5 rounded-(--control-radius) px-2 text-xs text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
        >
          <PlusIcon className="size-3.5" />
          {gt`New section`}
        </button>
      )}
    </div>
  );
}
