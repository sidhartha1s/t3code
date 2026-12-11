import { RegistryContext } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { PendingThreadRequests } from "@t3tools/client-runtime/state/thread-requests";
import { EnvironmentId, RuntimeRequestId, ThreadId } from "@t3tools/contracts";
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";

import "~/index.css";
import { render } from "../../../test/render";
import { SidebarNeedsYouAction } from "./SidebarNeedsYouAction";

const state = vi.hoisted(() => ({
  pending: null as unknown,
  respond: null as unknown as (value: unknown) => Promise<unknown>,
}));
vi.mock("../../state/threads", () => ({
  environmentThreadDetails: { pendingRequestsAtom: () => state.pending },
  threadEnvironment: { respondToApproval: "respondToApproval" },
}));
vi.mock("../../state/session", () => ({ useEnvironmentScope: () => true }));
vi.mock("../../state/use-orchestration-command", () => ({
  useOrchestrationCommand: () => state.respond,
}));

const THREAD = scopeThreadRef(EnvironmentId.make("environment"), ThreadId.make("thread"));

function setup(requests: PendingThreadRequests) {
  const pending = Atom.make<PendingThreadRequests | null>(requests);
  state.pending = pending;
  const respond = vi.fn(async (_value: unknown) => AsyncResult.success(undefined));
  state.respond = respond;
  return { respond, onOpen: vi.fn(), onRowClick: vi.fn(), registry: AtomRegistry.make() };
}

it("approves the pending request the way the chat's Approve does, without opening the row", async () => {
  const { respond, onOpen, onRowClick, registry } = setup({
    approvals: [
      {
        requestId: RuntimeRequestId.make("request"),
        requestKind: "command",
        createdAt: "2026-03-10T10:00:00.000Z",
        detail: "bun install",
        responseCapability: "live",
      },
    ],
    userInputs: [],
  });
  using _registry = { [Symbol.dispose]: () => registry.dispose() };
  await using screen = await render(
    <RegistryContext value={registry}>
      <div role="button" aria-label="Thread row" tabIndex={0} onClick={onRowClick}>
        <SidebarNeedsYouAction threadRef={THREAD} onOpen={onOpen} />
      </div>
    </RegistryContext>,
  );
  await screen.getByRole("button", { name: "Approve" }).click();
  expect(respond).toHaveBeenCalledWith({
    environmentId: THREAD.environmentId,
    input: { threadId: THREAD.threadId, requestId: "request", decision: "accept" },
  });
  expect(onOpen).not.toHaveBeenCalled();
  expect(onRowClick).not.toHaveBeenCalled();
});

it("only opens a thread that asks a question", async () => {
  const { respond, onOpen, onRowClick, registry } = setup({
    approvals: [],
    userInputs: [
      {
        requestId: RuntimeRequestId.make("question"),
        createdAt: "2026-03-10T10:00:00.000Z",
        questions: [],
        responseCapability: "live",
        dismissible: false,
      },
    ],
  });
  using _registry = { [Symbol.dispose]: () => registry.dispose() };
  await using screen = await render(
    <RegistryContext value={registry}>
      <div role="button" aria-label="Thread row" tabIndex={0} onClick={onRowClick}>
        <SidebarNeedsYouAction threadRef={THREAD} onOpen={onOpen} />
      </div>
    </RegistryContext>,
  );
  await expect.element(screen.getByRole("button", { name: "Approve" })).not.toBeInTheDocument();
  await screen.getByRole("button", { name: "Open thread" }).click();
  expect(onOpen).toHaveBeenCalledWith(THREAD);
  expect(onRowClick).not.toHaveBeenCalled();
  expect(respond).not.toHaveBeenCalled();
});
