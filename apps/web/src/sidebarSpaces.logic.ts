import type { SidebarSpace, SidebarSpaceSection } from "@t3tools/contracts";

import type { SidebarProjectSnapshot } from "./sidebarProjectGrouping";

type Sections = readonly SidebarSpaceSection[];
type SpaceGroup = Pick<SidebarProjectSnapshot, "projectKey"> & {
  memberProjects: ReadonlyArray<{ physicalProjectKey: string }>;
};

export function physicalKeysOf(group: SpaceGroup): string[] {
  return group.memberProjects.map((member) => member.physicalProjectKey);
}

/** The sidebar scope keys a space selects under this device's grouping. */
export function resolveSpaceScopeKeys(
  space: Pick<SidebarSpace, "projectKeys">,
  groups: readonly SpaceGroup[],
): string[] {
  const keys = new Set(space.projectKeys);
  return groups
    .filter((group) => group.memberProjects.some((member) => keys.has(member.physicalProjectKey)))
    .map((group) => group.projectKey);
}

export function isSpaceScopeActive(
  spaceScopeKeys: readonly string[],
  scopeKeys: readonly string[],
): boolean {
  if (spaceScopeKeys.length === 0 || spaceScopeKeys.length !== scopeKeys.length) return false;
  const scope = new Set(scopeKeys);
  return spaceScopeKeys.every((key) => scope.has(key));
}

export function spaceHasGroup(space: Pick<SidebarSpace, "projectKeys">, group: SpaceGroup) {
  return physicalKeysOf(group).some((key) => space.projectKeys.includes(key));
}

function move<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || target < 0 || target >= items.length) return [...items];
  const next = [...items];
  [next[index], next[target]] = [next[target]!, next[index]!];
  return next;
}

export function addSection(sections: Sections, section: { id: string; name: string }): Sections {
  const name = section.name.trim();
  if (!name) return sections;
  return [...sections, { id: section.id, name, spaces: [] }];
}

export function renameSection(sections: Sections, sectionId: string, name: string): Sections {
  const trimmed = name.trim();
  if (!trimmed) return sections;
  return sections.map((section) =>
    section.id === sectionId ? { ...section, name: trimmed } : section,
  );
}

export function moveSection(sections: Sections, sectionId: string, delta: -1 | 1): Sections {
  return move(
    sections,
    sections.findIndex((section) => section.id === sectionId),
    delta,
  );
}

/** Drops the heading and its spaces from the sidebar; projects and threads are untouched. */
export function removeSection(sections: Sections, sectionId: string): Sections {
  return sections.filter((section) => section.id !== sectionId);
}

export function addSpace(sections: Sections, sectionId: string, space: SidebarSpace): Sections {
  return sections.map((section) =>
    section.id === sectionId ? { ...section, spaces: [...section.spaces, space] } : section,
  );
}

export function updateSpace(
  sections: Sections,
  spaceId: string,
  update: (space: SidebarSpace) => SidebarSpace,
): Sections {
  return sections.map((section) => ({
    ...section,
    spaces: section.spaces.map((space) => (space.id === spaceId ? update(space) : space)),
  }));
}

export function renameSpace(sections: Sections, spaceId: string, name: string): Sections {
  const trimmed = name.trim();
  if (!trimmed) return sections;
  return updateSpace(sections, spaceId, (space) => ({ ...space, name: trimmed }));
}

export function setSpaceIcon(sections: Sections, spaceId: string, icon: string): Sections {
  const trimmed = icon.trim();
  return updateSpace(sections, spaceId, ({ icon: _icon, ...space }) =>
    trimmed ? { ...space, icon: trimmed } : space,
  );
}

export function addGroupToSpace(sections: Sections, spaceId: string, group: SpaceGroup): Sections {
  return updateSpace(sections, spaceId, (space) => ({
    ...space,
    projectKeys: [...new Set([...space.projectKeys, ...physicalKeysOf(group)])],
  }));
}

export function removeGroupFromSpace(
  sections: Sections,
  spaceId: string,
  group: SpaceGroup,
): Sections {
  const drop = new Set(physicalKeysOf(group));
  return updateSpace(sections, spaceId, (space) => ({
    ...space,
    projectKeys: space.projectKeys.filter((key) => !drop.has(key)),
  }));
}

export function moveSpace(sections: Sections, spaceId: string, delta: -1 | 1): Sections {
  return sections.map((section) => ({
    ...section,
    spaces: move(
      section.spaces,
      section.spaces.findIndex((space) => space.id === spaceId),
      delta,
    ),
  }));
}

export function moveSpaceToSection(
  sections: Sections,
  spaceId: string,
  sectionId: string,
): Sections {
  const space = sections.flatMap((section) => section.spaces).find((s) => s.id === spaceId);
  if (!space || !sections.some((section) => section.id === sectionId)) return sections;
  return addSpace(removeSpace(sections, spaceId), sectionId, space);
}

/** Removes the space from the sidebar only. */
export function removeSpace(sections: Sections, spaceId: string): Sections {
  return sections.map((section) => ({
    ...section,
    spaces: section.spaces.filter((space) => space.id !== spaceId),
  }));
}
