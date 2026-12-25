import "~/index.css";

import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { act, render } from "../../../test/render";
import { MAIN_CELL, SINGLE_PANE_LAYOUT } from "../../paneLayout.logic";
import { openThreadInPane, usePaneLayoutStore } from "../../paneLayoutStore";
import { useEnvironmentPresentation } from "../../state/presentation";
import { LayoutMenu } from "./LayoutMenu";
import { PANE_MIN_WIDTH_PX } from "./paneGrid.logic";
import { PaneGridHost } from "./PaneGridHost";

vi.mock("../../state/presentation", { spy: true });

// Wide enough for panes to show: under the `md` width only the main chat does.
async function setup() {
  await page.viewport(1400, 900);
  localStorage.clear();
  usePaneLayoutStore.setState({ layout: SINGLE_PANE_LAYOUT });
  return {
    [Symbol.dispose]() {
      usePaneLayoutStore.setState({ layout: SINGLE_PANE_LAYOUT });
      localStorage.clear();
    },
  };
}

function Window() {
  return (
    <div data-testid="window" className="flex">
      <LayoutMenu />
      <PaneGridHost mainRef={null}>
        <main data-testid="route-thread" />
      </PaneGridHost>
    </div>
  );
}

/** Single lays the thread view out as if nothing wrapped it: every wrapper draws no box. */
function expectUnwrappedLayout(main: Element, container: Element) {
  const wrappers: string[] = [];
  for (
    let node = main.parentElement;
    node !== null && node !== container;
    node = node.parentElement
  ) {
    wrappers.push(getComputedStyle(node).display);
  }
  expect(wrappers).toEqual(wrappers.map(() => "contents"));
}

async function pickShape(name: string) {
  await page.getByTestId("pane-layout-menu").click();
  await page.getByRole("menuitemradio", { name }).click();
}

it("splits the window from the Layout menu and brings the split back after a reload", async () => {
  using _fixture = await setup();
  await using screen = await render(<Window />);
  const main = screen.getByTestId("route-thread");
  const cells = screen.getByTestId("pane-grid-cell");

  // Single is the app as it was: the thread view is laid out where it always was.
  expectUnwrappedLayout(main.element(), screen.getByTestId("window").element());
  await expect.element(screen.getByTestId("pane-grid")).not.toBeInTheDocument();

  await pickShape("2x2");
  await expect.element(screen.getByTestId("pane-grid-main")).toContainElement(main.element());
  expect(cells.elements()).toHaveLength(3);

  // A reload starts from what local storage kept.
  const storageKey = usePaneLayoutStore.persist.getOptions().name!;
  const stored = localStorage.getItem(storageKey)!;
  await act(() => {
    usePaneLayoutStore.setState({ layout: SINGLE_PANE_LAYOUT });
    localStorage.setItem(storageKey, stored);
    return usePaneLayoutStore.persist.rehydrate();
  });
  expect(cells.elements()).toHaveLength(3);

  await pickShape("2 columns");
  expect(cells.elements()).toHaveLength(1);

  await pickShape("Single");
  await expect.element(screen.getByTestId("pane-grid")).not.toBeInTheDocument();
  expectUnwrappedLayout(main.element(), screen.getByTestId("window").element());
});

it("keeps the main chat mounted when the window splits and goes back to Single", async () => {
  using _fixture = await setup();
  await using screen = await render(<Window />);
  // The same node means React kept the thread view: its scroll, focus and selection survive.
  const node = screen.getByTestId("route-thread").element();

  await pickShape("2 columns");
  await expect.element(screen.getByTestId("pane-grid-main")).toContainElement(node);
  expect(screen.getByTestId("route-thread").element()).toBe(node);

  await pickShape("Single");
  await expect.element(screen.getByTestId("pane-grid")).not.toBeInTheDocument();
  expect(screen.getByTestId("route-thread").element()).toBe(node);
});

// No connection to this machine in the tests, so its chats never load and a pane only waits.
const chat = (id: string) =>
  scopeThreadRef(EnvironmentId.make("environment-studio"), ThreadId.make(id));

it("keeps every column at its minimum width and scrolls the row sideways past that", async () => {
  using _fixture = await setup();
  usePaneLayoutStore.setState({
    layout: { columns: [[MAIN_CELL], [chat("a"), chat("b")], [chat("c")], [null]] },
  });
  await using screen = await render(
    <div className="flex" style={{ width: 4 * PANE_MIN_WIDTH_PX - 200 }}>
      <PaneGridHost mainRef={null}>
        <main data-testid="route-thread" />
      </PaneGridHost>
    </div>,
  );
  const grid = screen.getByTestId("pane-grid").element();
  const cells = [...grid.querySelectorAll("[data-pane-cell]")];

  expect(cells.map((cell) => cell.getAttribute("data-pane-cell"))).toEqual([
    "0:0",
    "1:0",
    "1:1",
    "2:0",
    "3:0",
  ]);
  for (const cell of cells) {
    expect(cell.getBoundingClientRect().width).toBeGreaterThanOrEqual(PANE_MIN_WIDTH_PX);
  }
  // Four columns do not fit, so the row is wider than the window and the last one is off screen.
  expect(grid.scrollWidth).toBeGreaterThan(grid.clientWidth);
  expect(cells[4]!.getBoundingClientRect().right).toBeGreaterThan(
    grid.getBoundingClientRect().right,
  );
  // The stacked column splits its height between its two chats.
  const [upper, lower] = [cells[1]!.getBoundingClientRect(), cells[2]!.getBoundingClientRect()];
  expect(lower.top).toBeGreaterThanOrEqual(upper.bottom);
  expect(Math.abs(upper.height - lower.height)).toBeLessThanOrEqual(1);
});

it("keeps the main chat mounted when its cell moves to another column", async () => {
  using _fixture = await setup();
  usePaneLayoutStore.setState({ layout: { columns: [[MAIN_CELL], [null]] } });
  await using screen = await render(<Window />);
  const node = screen.getByTestId("route-thread").element();
  const left = () => screen.getByTestId("pane-grid-main").element().getBoundingClientRect().left;
  const before = left();

  await act(() => usePaneLayoutStore.setState({ layout: { columns: [[null], [MAIN_CELL]] } }));
  expect(left()).toBeGreaterThan(before);
  expect(screen.getByTestId("route-thread").element()).toBe(node);
});

it("closes a pane from its title bar and gives its space to the columns that stay", async () => {
  using _fixture = await setup();
  usePaneLayoutStore.setState({
    layout: { columns: [[MAIN_CELL], [chat("a")], [chat("b"), null]] },
  });
  await using screen = await render(
    <div className="flex" style={{ width: 1200 }}>
      <PaneGridHost mainRef={null}>
        <main data-testid="route-thread" />
      </PaneGridHost>
    </div>,
  );
  const width = (cell: string) =>
    document.querySelector(`[data-pane-cell="${cell}"]`)!.getBoundingClientRect().width;
  const closeButtons = () => screen.getByRole("button", { name: "Close pane" });
  // Three columns share 1200 px, less the lines between them.
  expect(Math.abs(width("0:0") - 400)).toBeLessThanOrEqual(1);

  // Every pane has a title bar with close, an empty one too. The empty cell under B goes first.
  expect(closeButtons().elements()).toHaveLength(3);
  await closeButtons().nth(2).click();
  expect(usePaneLayoutStore.getState().layout.columns).toEqual([
    [MAIN_CELL],
    [chat("a")],
    [chat("b")],
  ]);

  // A's column goes with its only pane, and the two columns left share the row.
  await closeButtons().nth(0).click();
  expect(usePaneLayoutStore.getState().layout.columns).toEqual([[MAIN_CELL], [chat("b")]]);
  expect(Math.abs(width("0:0") - 600)).toBeLessThanOrEqual(1);
  expect(Math.abs(width("1:0") - 600)).toBeLessThanOrEqual(1);
});

it("closes the main chat's pane from its top bar: the next chat becomes the main chat", async () => {
  using _fixture = await setup();
  usePaneLayoutStore.setState({ layout: { columns: [[MAIN_CELL], [chat("a")], [chat("b")]] } });
  await using screen = await render(<Window />);
  const navigate = vi.spyOn(screen.router!, "navigate").mockResolvedValue(undefined);

  await screen.getByTestId("pane-close-main").click();
  expect(navigate).toHaveBeenCalledWith(
    expect.objectContaining({
      params: { environmentId: chat("a").environmentId, threadId: chat("a").threadId },
    }),
  );
  expect(usePaneLayoutStore.getState().layout.columns).toEqual([[MAIN_CELL], [chat("b")]]);

  // With no other chat open there is no pane to close.
  await act(() => usePaneLayoutStore.setState({ layout: SINGLE_PANE_LAYOUT }));
  await expect.element(screen.getByTestId("pane-close-main")).not.toBeInTheDocument();
});

it("opens a chat from the sidebar's menu as a new column at the right end, scrolled into view", async () => {
  using _fixture = await setup();
  usePaneLayoutStore.setState({ layout: { columns: [[MAIN_CELL], [chat("a")]] } });
  await using screen = await render(
    <div className="flex" style={{ width: 2 * PANE_MIN_WIDTH_PX + 100 }}>
      <PaneGridHost mainRef={null}>
        <main data-testid="route-thread" />
      </PaneGridHost>
    </div>,
  );
  const grid = screen.getByTestId("pane-grid").element();

  await act(() => openThreadInPane(chat("b")));
  expect(usePaneLayoutStore.getState().layout.columns).toEqual([
    [MAIN_CELL],
    [chat("a")],
    [chat("b")],
  ]);
  // The third column does not fit beside the other two, so the row scrolls to show it.
  const added = document.querySelector('[data-pane-cell="2:0"]')!.getBoundingClientRect();
  expect(grid.scrollLeft).toBeGreaterThan(0);
  expect(Math.abs(added.right - grid.getBoundingClientRect().right)).toBeLessThanOrEqual(1);

  // From Single it is the second column, and a chat on screen already opens nothing.
  await act(() => usePaneLayoutStore.setState({ layout: SINGLE_PANE_LAYOUT }));
  await act(() => openThreadInPane(chat("a")));
  await act(() => openThreadInPane(chat("a")));
  expect(usePaneLayoutStore.getState().layout.columns).toEqual([[MAIN_CELL], [chat("a")]]);
});

it("opens a layout saved before columns, every chat in the cell it had", async () => {
  using _fixture = await setup();
  // What the grid version left in local storage: 2x2 with a chat top right and one bottom left.
  localStorage.clear();
  localStorage.setItem(
    "t3code:pane-layout:v1",
    JSON.stringify({
      state: { layout: { cols: 2, rows: 2, panes: [chat("a"), chat("b"), null] } },
      version: 0,
    }),
  );
  // The app reads its storage once, before it draws anything.
  await usePaneLayoutStore.persist.rehydrate();
  await using screen = await render(<Window />);

  expect(usePaneLayoutStore.getState().layout.columns).toEqual([
    [MAIN_CELL, chat("b")],
    [chat("a"), null],
  ]);
  expect(screen.getByTestId("grid-thread-pane").elements()).toHaveLength(2);
  expect(screen.getByTestId("pane-empty-cell").elements()).toHaveLength(1);
});

it("says which machine a pane waits for while that machine has not loaded its chat", async () => {
  using _fixture = await setup();
  using _machine = {
    [Symbol.dispose]: () => vi.mocked(useEnvironmentPresentation).mockRestore(),
  };
  vi.mocked(useEnvironmentPresentation).mockReturnValue({
    isReady: true,
    presentation: { entry: { target: { label: "Studio Mac" } } },
  } as unknown as ReturnType<typeof useEnvironmentPresentation>);
  const threadRef = chat("a");
  usePaneLayoutStore.setState({ layout: { columns: [[MAIN_CELL], [threadRef]] } });
  await using screen = await render(
    <PaneGridHost mainRef={null}>
      <main />
    </PaneGridHost>,
  );

  await expect
    .element(screen.getByTestId("grid-thread-pane"))
    .toHaveTextContent("Waiting for Studio Mac");
});
