import { RegistryContext } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { PendingThreadRequests } from "@t3tools/client-runtime/state/thread-requests";
import { EnvironmentId, RuntimeRequestId, ThreadId } from "@t3tools/contracts";
import { Atom, AtomRegistry } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";

import "~/index.css";
import { act, render } from "../../../test/render";
import { SidebarNeedsYouPreview } from "./SidebarNeedsYouPreview";

const atoms = vi.hoisted(() => ({
  pending: null as unknown,
  items: null as unknown,
}));
vi.mock("../../state/threads", () => ({
  environmentThreadDetails: {
    pendingRequestsAtom: () => atoms.pending,
    visibleTurnItemsAtom: () => atoms.items,
  },
}));

const THREAD = scopeThreadRef(EnvironmentId.make("environment"), ThreadId.make("thread"));
const LONG_REPLY = `I rebuilt the hero section, moved the booking widget above the fold, and ${"checked every breakpoint again ".repeat(8)}done.`;

function setup() {
  const pending = Atom.make<PendingThreadRequests | null>(null);
  const items = Atom.make<ReadonlyArray<{ item: { type: string; text?: string } }>>([]);
  atoms.pending = pending;
  atoms.items = items;
  return { pending, items, registry: AtomRegistry.make() };
}

it("shows the last reply on one clipped line, then the approval once one is asked", async () => {
  const { pending, items, registry } = setup();
  using _registry = { [Symbol.dispose]: () => registry.dispose() };
  const container = document.createElement("div");
  container.style.width = "260px";
  await using screen = await render(
    <RegistryContext value={registry}>
      <div className="flex">
        <SidebarNeedsYouPreview threadRef={THREAD} runError={null} />
      </div>
    </RegistryContext>,
    { container },
  );
  const line = screen.getByTestId("sidebar-needs-you-preview");
  await expect.element(line).toBeEmptyDOMElement();

  await act(() => registry.set(items, [{ item: { type: "assistant_message", text: LONG_REPLY } }]));
  const element = line.element() as HTMLElement;
  await expect.poll(() => element.textContent).toMatch(/^I rebuilt the hero section, .*…$/);
  expect(element.textContent!.length).toBeLessThanOrEqual(121);
  // One line high, the rest cut off rather than wrapped.
  expect(element.getBoundingClientRect().height).toBeLessThanOrEqual(20);
  expect(element.scrollWidth).toBeGreaterThan(element.clientWidth);

  await act(() =>
    registry.set(pending, {
      approvals: [
        {
          requestId: RuntimeRequestId.make("request"),
          requestKind: "command",
          createdAt: "2026-03-10T10:00:00.000Z",
          detail: "git push origin feat/needs-you",
          responseCapability: "live",
        },
      ],
      userInputs: [],
    }),
  );
  await expect.element(line).toHaveTextContent("git push origin feat/needs-you");
});

it("shows why the run stopped when it failed", async () => {
  const { items, registry } = setup();
  using _registry = { [Symbol.dispose]: () => registry.dispose() };
  await using screen = await render(
    <RegistryContext value={registry}>
      <SidebarNeedsYouPreview threadRef={THREAD} runError="Usage limit reached" />
    </RegistryContext>,
  );
  await act(() =>
    registry.set(items, [{ item: { type: "assistant_message", text: "Starting the build." } }]),
  );
  await expect
    .element(screen.getByTestId("sidebar-needs-you-preview"))
    .toHaveTextContent("Usage limit reached");
});
