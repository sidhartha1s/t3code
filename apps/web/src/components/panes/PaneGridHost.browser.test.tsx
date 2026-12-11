import { expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { act, render } from "../../../test/render";
import { SINGLE_PANE_LAYOUT } from "../../paneLayout.logic";
import { usePaneLayoutStore } from "../../paneLayoutStore";
import { LayoutMenu } from "./LayoutMenu";
import { PaneGridHost } from "./PaneGridHost";

function setup() {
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
  using _fixture = setup();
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
  using _fixture = setup();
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
