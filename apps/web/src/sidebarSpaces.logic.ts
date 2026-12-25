import { arrayMove } from "@dnd-kit/sortable";
import * as Schema from "effect/Schema";

import type { SidebarProjectSnapshot } from "./sidebarProjectGrouping";

const SidebarSpace = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  icon: Schema.optionalKey(Schema.String),
  /** Physical project keys, so a space survives each device's own grouping mode. */
  projectKeys: Schema.Array(Schema.String),
});
export type SidebarSpace = typeof SidebarSpace.Type;
const SidebarSpaceSection = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  spaces: Schema.Array(SidebarSpace),
});
export type SidebarSpaceSection = typeof SidebarSpaceSection.Type;
export const SpaceSections = Schema.Array(SidebarSpaceSection);
export type SpaceSections = typeof SpaceSections.Type;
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

function move<T>(items: readonly T[], index: number, delta: -1 | 1): readonly T[] {
  const target = index + delta;
  if (index < 0 || target < 0 || target >= items.length) return items;
  return arrayMove([...items], index, target);
}

function updateSection(
  sections: SpaceSections,
  sectionId: string,
  update: (section: SidebarSpaceSection) => SidebarSpaceSection,
): SpaceSections {
  return sections.map((section) => (section.id === sectionId ? update(section) : section));
}

function updateSpace(
  sections: SpaceSections,
  spaceId: string,
  update: (space: SidebarSpace) => SidebarSpace,
): SpaceSections {
  return sections.map((section) => ({
    ...section,
    spaces: section.spaces.map((space) => (space.id === spaceId ? update(space) : space)),
  }));
}

export function addSection(sections: SpaceSections, id: string, name: string): SpaceSections {
  return [...sections, { id, name, spaces: [] }];
}

export function renameSection(sections: SpaceSections, sectionId: string, name: string) {
  return updateSection(sections, sectionId, (section) => ({ ...section, name }));
}

export function moveSection(sections: SpaceSections, sectionId: string, delta: -1 | 1) {
  return move(
    sections,
    sections.findIndex((section) => section.id === sectionId),
    delta,
  );
}

export function removeSection(sections: SpaceSections, sectionId: string): SpaceSections {
  return sections.filter((section) => section.id !== sectionId);
}

export function addSpace(sections: SpaceSections, sectionId: string, space: SidebarSpace) {
  return updateSection(sections, sectionId, (section) => ({
    ...section,
    spaces: [...section.spaces, space],
  }));
}

export function renameSpace(sections: SpaceSections, spaceId: string, name: string) {
  return updateSpace(sections, spaceId, (space) => ({ ...space, name }));
}

export function setSpaceIcon(sections: SpaceSections, spaceId: string, icon: string) {
  return updateSpace(sections, spaceId, ({ icon: _icon, ...space }) =>
    icon ? { ...space, icon } : space,
  );
}

export function addGroupToSpace(sections: SpaceSections, spaceId: string, group: SpaceGroup) {
  return updateSpace(sections, spaceId, (space) => ({
    ...space,
    projectKeys: [...new Set([...space.projectKeys, ...physicalKeysOf(group)])],
  }));
}

export function removeGroupFromSpace(sections: SpaceSections, spaceId: string, group: SpaceGroup) {
  const drop = new Set(physicalKeysOf(group));
  return updateSpace(sections, spaceId, (space) => ({
    ...space,
    projectKeys: space.projectKeys.filter((key) => !drop.has(key)),
  }));
}

export function moveSpace(sections: SpaceSections, spaceId: string, delta: -1 | 1) {
  return sections.map((section) => {
    const index = section.spaces.findIndex((space) => space.id === spaceId);
    return index < 0 ? section : { ...section, spaces: move(section.spaces, index, delta) };
  });
}

export function moveSpaceToSection(sections: SpaceSections, spaceId: string, sectionId: string) {
  const space = sections.flatMap((section) => section.spaces).find((s) => s.id === spaceId);
  if (!space || !sections.some((section) => section.id === sectionId)) return sections;
  return addSpace(removeSpace(sections, spaceId), sectionId, space);
}

export function removeSpace(sections: SpaceSections, spaceId: string): SpaceSections {
  return sections.map((section) => ({
    ...section,
    spaces: section.spaces.filter((space) => space.id !== spaceId),
  }));
}
