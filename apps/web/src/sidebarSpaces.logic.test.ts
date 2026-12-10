import { describe, expect, it } from "vite-plus/test";

import {
  addGroupToSpace,
  addSection,
  addSpace,
  isSpaceScopeActive,
  moveSpaceToSection,
  removeGroupFromSpace,
  removeSection,
  resolveSpaceScopeKeys,
} from "./sidebarSpaces.logic";

const zbookSite = {
  projectKey: "repo:site",
  memberProjects: [{ physicalProjectKey: "zbook:/site" }],
};
const asusSite = {
  projectKey: "repo:site",
  memberProjects: [{ physicalProjectKey: "asus:/site" }],
};
const notes = {
  projectKey: "repo:notes",
  memberProjects: [{ physicalProjectKey: "zbook:/notes" }],
};

describe("sidebar spaces", () => {
  it("maps stored physical keys onto this device's grouped project keys", () => {
    const space = { projectKeys: ["asus:/site", "gone:/old"] };
    const groupedSite = {
      projectKey: "repo:site",
      memberProjects: [...zbookSite.memberProjects, ...asusSite.memberProjects],
    };
    expect(resolveSpaceScopeKeys(space, [groupedSite, notes])).toEqual(["repo:site"]);
    expect(resolveSpaceScopeKeys(space, [zbookSite, notes])).toEqual([]);
  });

  it("is active only when the scope holds exactly the space's projects", () => {
    expect(isSpaceScopeActive(["a", "b"], ["b", "a"])).toBe(true);
    expect(isSpaceScopeActive(["a"], ["a", "b"])).toBe(false);
    expect(isSpaceScopeActive([], [])).toBe(false);
  });

  it("moves a space between sections and removes only sidebar entries", () => {
    let sections = addSection(addSection([], { id: "work", name: " Work " }), {
      id: "home",
      name: "Home",
    });
    expect(addSection(sections, { id: "blank", name: "  " })).toBe(sections);
    sections = addSpace(sections, "work", { id: "s1", name: "Site", projectKeys: ["zbook:/site"] });
    sections = addGroupToSpace(sections, "s1", asusSite);
    sections = addGroupToSpace(sections, "s1", zbookSite);
    expect(sections[0]?.spaces[0]?.projectKeys).toEqual(["zbook:/site", "asus:/site"]);

    sections = removeGroupFromSpace(moveSpaceToSection(sections, "s1", "home"), "s1", asusSite);
    expect(
      sections.map((section) => [section.name, section.spaces.map((s) => s.projectKeys)]),
    ).toEqual([
      ["Work", []],
      ["Home", [["zbook:/site"]]],
    ]);
    expect(removeSection(sections, "home").map((section) => section.id)).toEqual(["work"]);
  });
});
