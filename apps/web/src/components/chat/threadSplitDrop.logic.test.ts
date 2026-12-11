import { describe, expect, it } from "vite-plus/test";

import { resolveThreadSplitDrop } from "./threadSplitDrop.logic";

const area = { left: 300, right: 1300, top: 50, bottom: 850 };
const drop = (overrides: Partial<Parameters<typeof resolveThreadSplitDrop>[0]> = {}) =>
  resolveThreadSplitDrop({
    point: { x: 1000, y: 400 },
    area,
    draggedCount: 1,
    canOpenBeside: true,
    alreadyBeside: false,
    ...overrides,
  });

describe("resolveThreadSplitDrop", () => {
  it("opens one thread beside from the right half of the chat", () => {
    expect(drop()).toBe("right");
    expect(drop({ point: { x: 800, y: 50 } })).toBe("right");
  });

  it("does nothing on the left half", () => {
    expect(drop({ point: { x: 799, y: 400 } })).toBeNull();
  });

  it("does nothing outside the chat", () => {
    expect(drop({ point: { x: 1000, y: 49 } })).toBeNull();
    expect(drop({ point: { x: 1000, y: 851 } })).toBeNull();
    expect(drop({ point: { x: 1301, y: 400 } })).toBeNull();
  });

  it("does nothing for the main thread or a thread of another environment", () => {
    expect(drop({ canOpenBeside: false })).toBeNull();
  });

  it("does nothing for the thread already beside", () => {
    expect(drop({ alreadyBeside: true })).toBeNull();
  });

  it("does nothing unless exactly one thread is dragged, since there is one beside slot", () => {
    // A group heading carries its listed threads: with one thread under it, it opens that thread.
    expect(drop({ draggedCount: 0 })).toBeNull();
    expect(drop({ draggedCount: 2 })).toBeNull();
  });
});
