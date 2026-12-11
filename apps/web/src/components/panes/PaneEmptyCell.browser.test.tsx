import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, RunId, ThreadId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { SINGLE_PANE_LAYOUT } from "../../paneLayout.logic";
import { usePaneLayoutStore } from "../../paneLayoutStore";
import { useQuietThreadShell, useQuietThreadShells } from "../../state/entities";
import { makeThreadFixture } from "../../test-fixtures";
// The grid loads the pane on demand; here it is loaded up front, so a click does not wait on it.
import "./GridThreadPane";
import { PaneGridHost } from "./PaneGridHost";

vi.mock("../../state/entities", { spy: true });
vi.mock("../ChatView", () => ({ default: () => <div data-testid="pane-chat" /> }));
vi.mock("../Sidebar", () => ({
  useSidebarLookups: () => ({
    serverConfigs: new Map([["environment-local", {}]]),
    environmentLabelById: new Map(),
    providerEntriesByEnvironment: new Map(),
    projectByKey: new Map(),
    projectDisplayNameByKey: new Map([["environment-local:project-test", "t3code"]]),
    projectIconFallbacksByKey: new Map(),
  }),
}));

const environmentId = EnvironmentId.make("environment-local");
const waiting = makeThreadFixture({
  id: ThreadId.make("waiting"),
  environmentId,
  title: "Fix the flaky login test",
  lastVisitedAt: "2026-03-10T09:00:00.000Z",
  latestRun: {
    runId: RunId.make("run-completed"),
    status: "completed",
    requestedAt: "2026-03-10T08:00:00.000Z",
    startedAt: "2026-03-10T08:00:00.000Z",
    completedAt: "2026-03-10T10:00:00.000Z",
    assistantMessageId: null,
  },
});
const subagent = makeThreadFixture({
  ...waiting,
  id: ThreadId.make("subagent"),
  title: "Subagent run",
  lineage: {
    rootThreadId: waiting.id,
    parentThreadId: waiting.id,
    relationshipToParent: "subagent",
  },
});

it("offers the chats that need the user in an empty pane, and a click opens one there", async () => {
  using _layout = {
    [Symbol.dispose]: () => usePaneLayoutStore.setState({ layout: SINGLE_PANE_LAYOUT }),
  };
  usePaneLayoutStore.setState({ layout: { cols: 2, rows: 1, panes: [null] } });
  vi.mocked(useQuietThreadShells).mockReturnValue([waiting, subagent]);
  vi.mocked(useQuietThreadShell).mockImplementation((ref) =>
    ref?.threadId === waiting.id ? waiting : null,
  );
  await using screen = await render(
    <PaneGridHost mainRef={null}>
      <main />
    </PaneGridHost>,
  );

  // The sidebar's row, so the chat is told apart by project, status and time; no subagent chats.
  const cell = screen.getByTestId("pane-empty-cell");
  const row = cell.getByRole("button", { name: /^Fix the flaky login test, .*t3code$/ });
  await expect.element(row).toBeVisible();
  expect(cell.getByTestId("sidebar-row-card").elements()).toHaveLength(1);

  await row.click();
  expect(usePaneLayoutStore.getState().layout.panes).toEqual([
    scopeThreadRef(environmentId, waiting.id),
  ]);
  const pane = screen.getByTestId("grid-thread-pane");
  await expect
    .element(pane.getByRole("heading", { name: "Fix the flaky login test" }))
    .toBeVisible();
  await expect.element(pane.getByTestId("pane-chat")).toBeInTheDocument();

  await pane.getByRole("button", { name: "Close pane" }).click();
  await expect.element(screen.getByTestId("pane-empty-cell")).toBeInTheDocument();
});
