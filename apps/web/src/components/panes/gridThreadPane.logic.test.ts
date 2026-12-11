import { describe, expect, it } from "vite-plus/test";

import { resolvePaneBody } from "./gridThreadPane.logic";

const shown = {
  renderState: "ready",
  listed: true,
  hiddenByTagFilter: false,
  inMainCell: false,
  besideMain: false,
  loadFailed: false,
  poppedOut: false,
} as const;

describe("resolvePaneBody", () => {
  it("shows a listed chat", () => {
    expect(resolvePaneBody(shown)).toBe("chat");
  });

  it("keeps the pane of a chat a tag filter hides, so it is back once the filter is off", () => {
    expect(resolvePaneBody({ ...shown, hiddenByTagFilter: true })).toBe("hidden");
  });

  it("waits for the chat's machine while the machine has not loaded the chat", () => {
    expect(resolvePaneBody({ ...shown, renderState: "loading", listed: false })).toBe("waiting");
  });

  it("gives the pane up only once the chat is deleted or archived", () => {
    expect(resolvePaneBody({ ...shown, renderState: "missing", listed: false })).toBe("gone");
    expect(resolvePaneBody({ ...shown, renderState: "missing", hiddenByTagFilter: true })).toBe(
      "gone",
    );
  });
});
