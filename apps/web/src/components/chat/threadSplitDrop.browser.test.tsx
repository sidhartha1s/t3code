import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, type ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { act, render } from "../../../test/render";
import { selectActiveRightPanelSurface, useRightPanelStore } from "../../rightPanelStore";
import { startThreadContextDrag } from "./threadContextDrag";
import { ThreadSplitDropZone } from "./ThreadSplitDropZone";
import { threadSplitDropTargetProps } from "./threadSplitDrop";

const ENVIRONMENT = EnvironmentId.make("environment-local");
const MAIN = scopeThreadRef(ENVIRONMENT, ThreadId.make("main-thread"));
const OTHER = scopeThreadRef(ENVIRONMENT, ThreadId.make("other-thread"));

// The chat spans x 100–400, so its right half starts at x 250.
const RIGHT_HALF = { x: 330, y: 100 };
const LEFT_HALF = { x: 160, y: 100 };

function Harness(props: { dragged: ScopedThreadRef }) {
  return (
    <div style={{ position: "fixed", left: 0, top: 0, display: "flex", height: 200 }}>
      <button
        type="button"
        data-testid="row"
        style={{ width: 100 }}
        onPointerDown={(event) =>
          startThreadContextDrag(event.nativeEvent, props.dragged, "Dragged chat")
        }
      >
        Dragged chat
      </button>
      <div style={{ position: "relative", width: 300 }} {...threadSplitDropTargetProps(MAIN)}>
        <ThreadSplitDropZone threadKey={scopedThreadKey(MAIN)} />
      </div>
    </div>
  );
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

async function dragTo(row: Element, point: { x: number; y: number }) {
  await act(() => {
    row.dispatchEvent(pointer("pointerdown", { x: 50, y: 100 }));
    document.dispatchEvent(pointer("pointermove", { x: 70, y: 100 }));
    document.dispatchEvent(pointer("pointermove", point));
  });
}

const release = (point: { x: number; y: number }) =>
  act(() => document.dispatchEvent(pointer("pointerup", point, 0)));

const zone = () => document.querySelector("[data-thread-split-drop-zone]");
const beside = () => selectActiveRightPanelSurface(useRightPanelStore.getState().byThreadKey, MAIN);

// Each test starts with no panel open beside the main thread.
function mount(dragged: ScopedThreadRef) {
  useRightPanelStore.setState({ byThreadKey: {} });
  return render(<Harness dragged={dragged} />);
}

describe("dragging a thread onto the chat", () => {
  it("shows the zone on the right half and opens the thread beside on release", async () => {
    await using screen = await mount(OTHER);
    await dragTo(screen.getByTestId("row").element(), RIGHT_HALF);
    expect(zone()).not.toBeNull();
    expect(zone()?.textContent).toContain("Open beside current thread");

    await release(RIGHT_HALF);
    expect(zone()).toBeNull();
    expect(beside()).toMatchObject({ kind: "thread", threadId: OTHER.threadId });
  });

  it("does nothing on the left half", async () => {
    await using screen = await mount(OTHER);
    await dragTo(screen.getByTestId("row").element(), LEFT_HALF);
    expect(zone()).toBeNull();

    await release(LEFT_HALF);
    expect(beside()).toBeNull();
  });

  it("does nothing when Escape cancels the drag", async () => {
    await using screen = await mount(OTHER);
    await dragTo(screen.getByTestId("row").element(), RIGHT_HALF);
    expect(zone()).not.toBeNull();

    await act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(zone()).toBeNull();
    await release(RIGHT_HALF);
    expect(beside()).toBeNull();
  });

  it("does nothing for the main thread", async () => {
    await using screen = await mount(MAIN);
    await dragTo(screen.getByTestId("row").element(), RIGHT_HALF);
    expect(zone()).toBeNull();

    await release(RIGHT_HALF);
    expect(beside()).toBeNull();
  });

  it("does nothing for the thread already beside", async () => {
    await using screen = await mount(OTHER);
    useRightPanelStore.getState().openThread(MAIN, OTHER.threadId);
    const before = useRightPanelStore.getState().byThreadKey;
    await dragTo(screen.getByTestId("row").element(), RIGHT_HALF);
    expect(zone()).toBeNull();

    await release(RIGHT_HALF);
    expect(useRightPanelStore.getState().byThreadKey).toBe(before);
  });
});
