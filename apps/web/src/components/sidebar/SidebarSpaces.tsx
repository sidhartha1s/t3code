import { useAtomValue } from "@effect/atom-react";
import {
  AuthSettingsWriteScope,
  type ContextMenuItem,
  type SidebarSpace,
  type SidebarSpaceSection,
} from "@t3tools/contracts";
import { settlePromise } from "@t3tools/client-runtime/state/runtime";
import { useGT } from "gt-react";
import { EllipsisIcon, LayersIcon, PlusIcon } from "lucide-react";
import { useState, type MouseEvent, type ReactNode } from "react";

import { contextMenuSourceOf } from "../../contextMenuSource";
import {
  usePrimarySettings,
  usePrimarySettingsAvailable,
  useUpdatePrimarySettings,
} from "../../hooks/useSettings";
import { useStableCallback } from "../../hooks/useStableCallback";
import { cn, randomUUID } from "../../lib/utils";
import { readLocalApi } from "../../localApi";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { usePrimaryEnvironment } from "../../state/environments";
import { primaryServerConfigAtom } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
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
  type SpaceSections,
} from "../../sidebarSpaces.logic";
import { Button } from "../ui/button";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { ThreadRenameInput } from "./SidebarThreadRow";

type Update = (sections: SpaceSections) => SpaceSections;
type MenuEntry = {
  label: string;
  run?: () => void;
  children?: readonly MenuEntry[];
  header?: boolean;
  destructive?: boolean;
  separatorBefore?: boolean;
};
type Editing = {
  id: string;
  value: string;
  label: string;
  allowEmpty?: boolean;
  trimTo?: "grapheme";
  apply: (sections: SpaceSections, value: string) => SpaceSections;
};

async function showMenu(event: MouseEvent, entries: readonly MenuEntry[]) {
  event.preventDefault();
  const api = readLocalApi();
  if (!api || entries.length === 0) return;
  const runs = new Map<string, () => void>();
  const toItems = (list: readonly MenuEntry[], prefix: string): ContextMenuItem[] =>
    list.map(({ run, children, ...entry }, index) => {
      const id = `${prefix}${index}`;
      if (run) runs.set(id, run);
      return { ...entry, id, ...(children ? { children: toItems(children, `${id}.`) } : {}) };
    });
  const items = toItems(entries, "");
  const source = contextMenuSourceOf(event);
  const bounds = event.currentTarget.getBoundingClientRect();
  const position =
    source === "keyboard"
      ? { x: bounds.left, y: bounds.bottom }
      : { x: event.clientX, y: event.clientY };
  const clicked = await settlePromise(() => api.contextMenu.show(items, position, source));
  if (clicked._tag === "Success" && clicked.value) runs.get(clicked.value)?.();
}

function RowIconButton(props: {
  label: string;
  onClick: (event: MouseEvent) => void;
  children: ReactNode;
}) {
  return (
    <SharedTooltipTrigger
      render={
        <Button
          size="icon-xs"
          variant="ghost-muted"
          aria-label={props.label}
          onClick={props.onClick}
        />
      }
      label={props.label}
    >
      {props.children}
    </SharedTooltipTrigger>
  );
}

function firstGrapheme(value: string): string {
  const [first] = new Intl.Segmenter().segment(value.trim());
  return first?.segment ?? "";
}

const revealOnRowHover =
  "flex opacity-0 focus-within:opacity-100 group-hover/space-row:opacity-100 pointer-coarse:opacity-100";

export function SidebarSpaces(props: {
  projectGroups: readonly SidebarProjectSnapshot[];
  projectScopeKeys: readonly string[];
  onSetProjectScopeKeys: (keys: readonly string[]) => void;
}) {
  const gt = useGT();
  const sections = usePrimarySettings((settings) => settings.sidebarSpaceSections);
  const updateSettings = useUpdatePrimarySettings();
  const available = usePrimarySettingsAvailable();
  const loaded = useAtomValue(primaryServerConfigAtom) !== null;
  const canEdit = useEnvironmentScope(
    usePrimaryEnvironment()?.environmentId ?? null,
    AuthSettingsWriteScope,
  );
  const [editing, setEditing] = useState<Editing | null>(null);
  // Stable, so a menu that resolves after a remote edit still applies to the latest sections.
  const save = useStableCallback((update: Update) =>
    updateSettings({ sidebarSpaceSections: update(sections) }),
  );
  const startEditing = (next: Omit<Editing, "value"> & { value?: string }) =>
    setEditing({ value: "", ...next });
  const commitEdit = () => {
    if (!editing) return;
    const value =
      editing.trimTo === "grapheme" ? firstGrapheme(editing.value) : editing.value.trim();
    if (value || editing.allowEmpty) save((current) => editing.apply(current, value));
    setEditing(null);
  };
  const editor = (id: string) =>
    editing?.id === id ? (
      <div key={id} className="flex h-8 items-center px-1">
        <ThreadRenameInput
          title={editing.value}
          ariaLabel={editing.label}
          placeholder={editing.label}
          onTitleChange={(value) => setEditing({ ...editing, value })}
          onCommit={commitEdit}
          onCancel={() => setEditing(null)}
        />
      </div>
    ) : null;
  const projectEntries = (
    groups: readonly SidebarProjectSnapshot[],
    run: (group: SidebarProjectSnapshot) => void,
  ) => groups.map((group) => ({ label: group.displayName, run: () => run(group) }));

  const sectionAddEntries = (section: SidebarSpaceSection): MenuEntry[] => [
    { label: gt`Add a project as a space`, header: true },
    ...projectEntries(props.projectGroups, (group) => {
      const space = {
        id: randomUUID(),
        name: group.displayName,
        projectKeys: physicalKeysOf(group),
      };
      save((current) => addSpace(current, section.id, space));
    }),
  ];

  const sectionEntries = (section: SidebarSpaceSection): MenuEntry[] => [
    {
      label: gt`Rename section`,
      run: () =>
        startEditing({
          id: `section:${section.id}`,
          value: section.name,
          label: gt`Section name`,
          apply: (current, name) => renameSection(current, section.id, name),
        }),
    },
    { label: gt`Move up`, run: () => save((current) => moveSection(current, section.id, -1)) },
    { label: gt`Move down`, run: () => save((current) => moveSection(current, section.id, 1)) },
    {
      label: gt`Remove section from sidebar`,
      destructive: true,
      separatorBefore: true,
      run: () => save((current) => removeSection(current, section.id)),
    },
  ];

  const spaceEntries = (
    section: SidebarSpaceSection,
    space: SidebarSpace,
    scopeKeys: readonly string[],
  ): MenuEntry[] => {
    const inSpace = props.projectGroups.filter((group) => scopeKeys.includes(group.projectKey));
    const notInSpace = props.projectGroups.filter((group) => !scopeKeys.includes(group.projectKey));
    const otherSections = sections.filter((candidate) => candidate.id !== section.id);
    return [
      {
        label: gt`Rename`,
        run: () =>
          startEditing({
            id: `space:${space.id}`,
            value: space.name,
            label: gt`Space name`,
            apply: (current, name) => renameSpace(current, space.id, name),
          }),
      },
      {
        label: gt`Change icon`,
        run: () =>
          startEditing({
            id: `space:${space.id}`,
            value: space.icon ?? "",
            label: gt`Emoji or letter`,
            allowEmpty: true,
            trimTo: "grapheme",
            apply: (current, icon) => setSpaceIcon(current, space.id, icon),
          }),
      },
      ...(notInSpace.length > 0
        ? [
            {
              label: gt`Add project`,
              children: projectEntries(notInSpace, (group) =>
                save((current) => addGroupToSpace(current, space.id, group)),
              ),
            },
          ]
        : []),
      ...(inSpace.length > 1
        ? [
            {
              label: gt`Remove project`,
              children: projectEntries(inSpace, (group) =>
                save((current) => removeGroupFromSpace(current, space.id, group)),
              ),
            },
          ]
        : []),
      ...(otherSections.length > 0
        ? [
            {
              label: gt`Move to section`,
              children: otherSections.map((target) => ({
                label: target.name,
                run: () => save((current) => moveSpaceToSection(current, space.id, target.id)),
              })),
            },
          ]
        : []),
      { label: gt`Move up`, run: () => save((current) => moveSpace(current, space.id, -1)) },
      { label: gt`Move down`, run: () => save((current) => moveSpace(current, space.id, 1)) },
      {
        label: gt`Remove from sidebar`,
        destructive: true,
        separatorBefore: true,
        run: () => save((current) => removeSpace(current, space.id)),
      },
    ];
  };

  // Before the primary config arrives, sections read as the empty default; an edit then would
  // overwrite the saved list on every synced server.
  if (!available || !loaded) return null;

  return (
    <div className="flex flex-col gap-0.5 px-0.5 pb-2" data-testid="sidebar-spaces">
      {sections.map((section) => (
        <div key={section.id} role="group" aria-label={section.name} className="flex flex-col">
          {editor(`section:${section.id}`) ?? (
            <div
              className="group/space-row flex h-7 items-center gap-1 px-2 text-xs font-medium text-sidebar-muted-foreground"
              onContextMenu={
                canEdit ? (event) => void showMenu(event, sectionEntries(section)) : undefined
              }
            >
              <span className="min-w-0 truncate">{section.name}</span>
              <span aria-hidden className="h-px min-w-2 flex-1 bg-sidebar-border/50" />
              {canEdit ? (
                <>
                  <span className={revealOnRowHover}>
                    <RowIconButton
                      label={gt`Section options`}
                      onClick={(event) => void showMenu(event, sectionEntries(section))}
                    >
                      <EllipsisIcon aria-hidden />
                    </RowIconButton>
                  </span>
                  <RowIconButton
                    label={gt`Add space to ${{ name: section.name }}`}
                    onClick={(event) => void showMenu(event, sectionAddEntries(section))}
                  >
                    <PlusIcon aria-hidden />
                  </RowIconButton>
                </>
              ) : null}
            </div>
          )}
          {section.spaces.map((space) => {
            const scopeKeys = resolveSpaceScopeKeys(space, props.projectGroups);
            const active = isSpaceScopeActive(scopeKeys, props.projectScopeKeys);
            const openMenu = (event: MouseEvent) =>
              void showMenu(event, spaceEntries(section, space, scopeKeys));
            return (
              editor(`space:${space.id}`) ?? (
                <div
                  key={space.id}
                  className={cn(
                    "group/space-row flex h-8 items-center gap-1 rounded-(--control-radius) pe-1 hover:bg-sidebar-row-hover",
                    active &&
                      "bg-sidebar-row-active light:ring-1 light:ring-inset light:ring-sidebar-border/70",
                  )}
                  onContextMenu={canEdit ? openMenu : undefined}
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
                  {canEdit ? (
                    <span className={revealOnRowHover}>
                      <RowIconButton label={gt`Space options`} onClick={openMenu}>
                        <EllipsisIcon aria-hidden />
                      </RowIconButton>
                    </span>
                  ) : null}
                </div>
              )
            );
          })}
        </div>
      ))}
      {!canEdit
        ? null
        : (editor("new-section") ?? (
            <button
              type="button"
              onClick={() =>
                startEditing({
                  id: "new-section",
                  label: gt`Section name`,
                  apply: (current, name) => addSection(current, randomUUID(), name),
                })
              }
              className="flex h-7 items-center gap-1.5 rounded-(--control-radius) px-2 text-xs text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
            >
              <PlusIcon className="size-3.5" />
              {gt`New section`}
            </button>
          ))}
    </div>
  );
}
