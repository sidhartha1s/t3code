import "~/index.css";

import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, type ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { act, render } from "../../../test/render";
import { MAIN_CELL, SINGLE_PANE_LAYOUT, type PaneLayout } from "../../paneLayout.logic";
import { usePaneLayoutStore } from "../../paneLayoutStore";
import { startThreadContextDrag } from "../chat/threadContextDrag";
import { PaneGridHost } from "./PaneGridHost";

// No connection to this machine in the tests, so a pane's chat never loads and the pane waits.
const chat = (id: string) =>
  scopeThreadRef(EnvironmentId.make("environment-studio"), ThreadId.make(id));
const MAIN = chat("main");
const OTHER = chat("other");
const DRAGGED = chat("dragged");
const SIDEBAR_WIDTH = 200;

/** A sidebar row to drag from, and the chat area beside it as the route lays it out. */
function Window(props: { dragged: ScopedThreadRef; width: number }) {
  return (
    <div className="fixed top-0 left-0 flex" style={{ width: props.width }}>
      <button
        type="button"
        data-testid="row"
        className="shrink-0"
        style={{ width: SIDEBAR_WIDTH }}
        onPointerDown={(event) =>
          startThreadContextDrag(event.nativeEvent, props.dragged, "Dragged chat")
        }
      >
        Dragged chat
      </button>
      <PaneGridHost mainRef={MAIN}>
        <main data-testid="route-thread" className="h-svh min-w-0 flex-1 md:h-dvh" />
      </PaneGridHost>
    </div>
  );
}

async function mount(
  layout: PaneLayout,
  options: { dragged?: ScopedThreadRef; width?: number } = {},
) {
  await page.viewport(1400, 900);
  localStorage.clear();
  usePaneLayoutStore.setState({ layout });
  const screen = await render(
    <Window dragged={options.dragged ?? DRAGGED} width={options.width ?? 1400} />,
  );
  return Object.assign(screen, {
    async [Symbol.asyncDispose]() {
      await screen.unmount();
      usePaneLayoutStore.setState({ layout: SINGLE_PANE_LAYOUT });
      localStorage.clear();
    },
  });
}

function pointer(type: string, point: { x: number; y: number }, buttons = 1) {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    isPrimary: true,
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    buttons,
    clientX: point.x,
    clientY: point.y,
  });
}

/** Presses the sidebar row and drags to `point`, without releasing. */
async function dragTo(point: { x: number; y: number }) {
  const row = document.querySelector("[data-testid=row]")!;
  await act(() => {
    row.dispatchEvent(pointer("pointerdown", { x: 50, y: 100 }));
    document.dispatchEvent(pointer("pointermove", { x: 70, y: 100 }));
    document.dispatchEvent(pointer("pointermove", point));
  });
}

const moveTo = (point: { x: number; y: number }) =>
  act(() => document.dispatchEvent(pointer("pointermove", point)));
const release = (point: { x: number; y: number }) =>
  act(() => document.dispatchEvent(pointer("pointerup", point, 0)));

const preview = () => document.querySelector<HTMLElement>("[data-pane-drop-preview]");
const cellAt = (column: number, row: number) =>
  document.querySelector<HTMLElement>(`[data-pane-cell="${column}:${row}"]`)!;
const columns = () => usePaneLayoutStore.getState().layout.columns;

/** A point of an element's box, as shares of its width and height. */
function pointIn(element: Element, across: number, down: number) {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width * across, y: box.top + box.height * down };
}

function expectSameBox(actual: DOMRect, expected: DOMRect) {
  for (const side of ["left", "top", "width", "height"] as const) {
    expect(Math.abs(actual[side] - expected[side]), side).toBeLessThanOrEqual(1);
  }
}

describe("dragging a chat over the panes", () => {
  it("previews a new column on the right of a single chat and opens the chat there", async () => {
    await using screen = await mount(SINGLE_PANE_LAYOUT);
    const area = screen.getByTestId("route-thread").element().getBoundingClientRect();
    await dragTo(pointIn(screen.getByTestId("route-thread").element(), 0.9, 0.5));

    // While still dragging: the right half of the chat area, where the second column will be.
    const shown = preview()!.getBoundingClientRect();
    expect(preview()!.dataset.paneDropPreview).toBe("column");
    expect(preview()!.textContent).toBe("New column");
    expect(Math.abs(shown.left - (area.left + area.width / 2))).toBeLessThanOrEqual(1);
    expect(Math.abs(shown.right - area.right)).toBeLessThanOrEqual(1);
    expect(Math.abs(shown.height - area.height)).toBeLessThanOrEqual(1);
    expect(columns()).toEqual([[MAIN_CELL]]);

    await release(pointIn(screen.getByTestId("route-thread").element(), 0.9, 0.5));
    expect(preview()).toBeNull();
    expect(columns()).toEqual([[MAIN_CELL], [DRAGGED]]);
    expectSameBox(cellAt(1, 0).getBoundingClientRect(), shown);
    await expect.element(screen.getByTestId("grid-thread-pane")).toBeVisible();
  });

  it("previews a new column on the left and moves the main chat over without remounting it", async () => {
    await using screen = await mount(SINGLE_PANE_LAYOUT);
    const node = screen.getByTestId("route-thread").element();
    const area = node.getBoundingClientRect();
    await dragTo(pointIn(node, 0.1, 0.5));

    const shown = preview()!.getBoundingClientRect();
    expect(Math.abs(shown.left - area.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(shown.width - area.width / 2)).toBeLessThanOrEqual(1);

    await release(pointIn(node, 0.1, 0.5));
    expect(columns()).toEqual([[DRAGGED], [MAIN_CELL]]);
    expectSameBox(cellAt(0, 0).getBoundingClientRect(), shown);
    expect(screen.getByTestId("route-thread").element()).toBe(node);
  });

  it("previews the lower half of a pane's column and stacks the chat under it", async () => {
    await using _screen = await mount({ columns: [[MAIN_CELL], [OTHER]] });
    const point = pointIn(cellAt(1, 0), 0.5, 0.9);
    const pane = cellAt(1, 0).getBoundingClientRect();
    await dragTo(point);

    const shown = preview()!.getBoundingClientRect();
    expect(preview()!.dataset.paneDropPreview).toBe("stack");
    expect(preview()!.textContent).toBe("Stack here");
    expect(Math.abs(shown.left - pane.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(shown.width - pane.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(shown.bottom - pane.bottom)).toBeLessThanOrEqual(1);
    expect(Math.abs(shown.height - pane.height / 2)).toBeLessThanOrEqual(1);

    await release(point);
    expect(columns()).toEqual([[MAIN_CELL], [OTHER, DRAGGED]]);
    expectSameBox(cellAt(1, 1).getBoundingClientRect(), shown);
  });

  it("stacks above a pane from its top strip", async () => {
    await using _screen = await mount({ columns: [[MAIN_CELL], [OTHER]] });
    const point = pointIn(cellAt(1, 0), 0.5, 0.1);
    await dragTo(point);
    const shown = preview()!.getBoundingClientRect();

    await release(point);
    expect(columns()).toEqual([[MAIN_CELL], [DRAGGED, OTHER]]);
    expectSameBox(cellAt(1, 0).getBoundingClientRect(), shown);
  });

  it("covers a pane from its center and shows the chat there instead on release", async () => {
    await using _screen = await mount({ columns: [[MAIN_CELL], [OTHER]] });
    const point = pointIn(cellAt(1, 0), 0.5, 0.5);
    await dragTo(point);

    expect(preview()!.dataset.paneDropPreview).toBe("replace");
    expect(preview()!.textContent).toBe("Show here");
    expectSameBox(preview()!.getBoundingClientRect(), cellAt(1, 0).getBoundingClientRect());

    await release(point);
    expect(columns()).toEqual([[MAIN_CELL], [DRAGGED]]);
  });

  it("covers the main chat from its center and makes the dropped chat the main chat", async () => {
    await using screen = await mount({ columns: [[MAIN_CELL], [OTHER]] });
    const navigate = vi.spyOn(screen.router!, "navigate").mockResolvedValue(undefined);
    const point = pointIn(cellAt(0, 0), 0.5, 0.5);
    await dragTo(point);

    expect(preview()!.textContent).toBe("Show here");
    expectSameBox(preview()!.getBoundingClientRect(), cellAt(0, 0).getBoundingClientRect());

    await release(point);
    expect(navigate).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { environmentId: DRAGGED.environmentId, threadId: DRAGGED.threadId },
      }),
    );
    // The route does the rest: the panes stay as they are.
    expect(columns()).toEqual([[MAIN_CELL], [OTHER]]);
  });

  it("shows a preview at every point over the panes, and follows the pointer between zones", async () => {
    await using screen = await mount({ columns: [[MAIN_CELL], [OTHER]] });
    const grid = screen.getByTestId("pane-grid").element();
    await dragTo(pointIn(grid, 0.5, 0.5));

    const kinds = new Set<string>();
    for (let across = 0.02; across < 1; across += 0.04) {
      for (let down = 0.02; down < 1; down += 0.04) {
        await moveTo(pointIn(grid, across, down));
        expect(preview(), `no preview at ${across}, ${down}`).not.toBeNull();
        kinds.add(preview()!.dataset.paneDropPreview!);
      }
    }
    expect([...kinds].toSorted()).toEqual(["column", "replace", "stack"]);

    // Over the sidebar the drag is back in the list and nothing is marked.
    await moveTo({ x: 50, y: 300 });
    expect(preview()).toBeNull();
    await release({ x: 50, y: 300 });
    expect(columns()).toEqual([[MAIN_CELL], [OTHER]]);
  });

  it("marks the pane a chat already has, and opens nothing for it", async () => {
    await using _screen = await mount({ columns: [[MAIN_CELL], [OTHER]] }, { dragged: OTHER });
    const point = pointIn(cellAt(0, 0), 0.9, 0.5);
    await dragTo(point);

    expect(preview()!.dataset.paneDropPreview).toBe("shown");
    expect(preview()!.textContent).toBe("Already open here");
    expectSameBox(preview()!.getBoundingClientRect(), cellAt(1, 0).getBoundingClientRect());

    await release(point);
    expect(columns()).toEqual([[MAIN_CELL], [OTHER]]);
  });

  it("does nothing when Escape cancels the drag", async () => {
    await using screen = await mount(SINGLE_PANE_LAYOUT);
    const point = pointIn(screen.getByTestId("route-thread").element(), 0.9, 0.5);
    await dragTo(point);
    expect(preview()).not.toBeNull();

    await act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(preview()).toBeNull();
    await release(point);
    expect(columns()).toEqual([[MAIN_CELL]]);
  });

  it("previews a column past the right edge where the row will have scrolled it", async () => {
    // Room for two columns of 380 px beside the sidebar, and a third that will not fit.
    await using screen = await mount({ columns: [[MAIN_CELL], [OTHER]] }, { width: 1100 });
    const grid = screen.getByTestId("pane-grid").element();
    const point = pointIn(cellAt(1, 0), 0.9, 0.5);
    await dragTo(point);

    const shown = preview()!.getBoundingClientRect();
    expect(Math.abs(shown.right - grid.getBoundingClientRect().right)).toBeLessThanOrEqual(1);

    await release(point);
    expect(columns()).toEqual([[MAIN_CELL], [OTHER], [DRAGGED]]);
    expect(grid.scrollLeft).toBeGreaterThan(0);
    expectSameBox(cellAt(2, 0).getBoundingClientRect(), shown);
  });
});
