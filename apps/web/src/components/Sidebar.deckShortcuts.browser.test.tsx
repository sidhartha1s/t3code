import { createMemoryHistory } from "@tanstack/react-router";
import { RuntimeRequestId, ThreadId } from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
import { openCommandPalette } from "~/commandPaletteBus";
// The thread route loads ChatView lazily; its first transform would eat the test's timeout.
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { selectActiveRightPanelSurface, useRightPanelStore } from "~/rightPanelStore";
import { getRouter } from "~/router";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { render } from "../../test/render";

// The socket is the only fake layer; the keybindings are the app's defaults.
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

vi.mock(import("~/rpc/requestLatencyState"), async (original) => ({
  ...(await original()),
  trackRpcRequestSent: () => {},
}));

const asking = (name: string, at: string) => ({
  ...threadWithHistory(name, 1),
  pendingRuntimeRequest: {
    id: RuntimeRequestId.make(`${name}-question`),
    kind: "user_input" as const,
    createdAt: DateTime.makeUnsafe(at),
  },
});

const path = (id: string) => `/${ENVIRONMENT_ID}/${id}`;
const idle = threadWithHistory("thread-idle", 1);
// Oldest wait first: thread-early leads the Needs you list.
const late = asking("thread-late", "2026-03-17T19:20:00.000Z");
const early = asking("thread-early", "2026-03-17T19:10:00.000Z");

async function openApp() {
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await page.viewport(1400, 900);
  const router = getRouter(createMemoryHistory({ initialEntries: [path(idle.id)] }));
  await router.load();
  const app = await render(<AppRoot router={router} />, { router: false });
  return { router, app };
}

it("walks the Needs you list from the keyboard, even from the composer", async () => {
  using _environment = installFakeEnvironment([idle, late, early]);
  using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Win32");
  const { router, app } = await openApp();
  await using _app = app;

  await expect
    .element(page.getByTestId("sidebar-needs-you-shortcut"))
    .toHaveTextContent("Alt+J / Alt+K");

  await userEvent.click(page.getByTestId("composer-editor"));
  await userEvent.keyboard("{Alt>}j{/Alt}");
  await vi.waitFor(() => expect(router.history.location.pathname).toBe(path(early.id)));
  await userEvent.keyboard("{Alt>}j{/Alt}");
  await vi.waitFor(() => expect(router.history.location.pathname).toBe(path(late.id)));
  await userEvent.keyboard("{Alt>}j{/Alt}");
  await vi.waitFor(() => expect(router.history.location.pathname).toBe(path(early.id)));
  await userEvent.keyboard("{Alt>}k{/Alt}");
  await vi.waitFor(() => expect(router.history.location.pathname).toBe(path(late.id)));

  // Nothing is running, so the Moving jump stays put.
  await userEvent.keyboard("{Alt>}m{/Alt}");
  expect(router.history.location.pathname).toBe(path(late.id));

  // Beside the current thread, not in place of it.
  await userEvent.keyboard("{Alt>}{Shift>}j{/Shift}{/Alt}");
  const lateRef = { environmentId: ENVIRONMENT_ID, threadId: ThreadId.make(late.id) };
  await vi.waitFor(() =>
    expect(
      selectActiveRightPanelSurface(useRightPanelStore.getState().byThreadKey, lateRef),
    ).toMatchObject({ kind: "thread", threadId: early.id }),
  );
  expect(router.history.location.pathname).toBe(path(late.id));
});

it("runs the same command from a command palette row that shows its binding", async () => {
  using _environment = installFakeEnvironment([idle, late, early]);
  using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("Win32");
  const { router, app } = await openApp();
  await using _app = app;
  await expect.element(page.getByTestId("sidebar-needs-you-shortcut")).toBeVisible();

  openCommandPalette({ query: "next chat that needs you" });
  const row = await vi.waitFor(() => {
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((element) =>
      element.textContent?.includes("Go to next chat that needs you"),
    );
    expect(option).toBeDefined();
    return option!;
  });
  expect(row.textContent).toContain("Alt+J");
  row.click();
  await vi.waitFor(() => expect(router.history.location.pathname).toBe(path(early.id)));
});
