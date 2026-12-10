import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { useRightPanelStore } from "../../rightPanelStore";
import { useQuietThreadShells } from "../../state/entities";
import { makeThreadFixture } from "../../test-fixtures";
import { SplitThreadMenu } from "./SplitThreadMenu";

vi.mock("../../state/entities", { spy: true });

const environmentId = EnvironmentId.make("environment-local");
const host = scopeThreadRef(environmentId, ThreadId.make("host"));

function thread(id: string, title: string, updatedAt: string) {
  return makeThreadFixture({ id: ThreadId.make(id), environmentId, title, updatedAt });
}

describe("SplitThreadMenu", () => {
  it("opens the picked thread beside the one on screen", async () => {
    vi.mocked(useQuietThreadShells).mockReturnValue([
      thread("host", "Host thread", "2026-03-10T12:00:00.000Z"),
      thread("older", "Older thread", "2026-03-10T08:00:00.000Z"),
      thread("newer", "Newer thread", "2026-03-10T11:00:00.000Z"),
    ]);
    const openThread = vi.spyOn(useRightPanelStore.getState(), "openThread");

    await using screen = await render(<SplitThreadMenu hostRef={host} />);
    await userEvent.click(screen.getByRole("button", { name: "Split" }));

    const items = screen.getByTestId("split-thread-menu-item");
    await expect.element(items.first()).toHaveTextContent("Newer thread");
    await expect.element(screen.getByText("Host thread")).not.toBeInTheDocument();
    await userEvent.click(screen.getByText("Older thread"));

    expect(openThread).toHaveBeenCalledWith(host, ThreadId.make("older"));
  });

  it("is disabled with no thread on screen", async () => {
    vi.mocked(useQuietThreadShells).mockReturnValue([
      thread("a", "Some thread", "2026-03-10T08:00:00.000Z"),
    ]);

    await using screen = await render(<SplitThreadMenu hostRef={null} />);

    await expect.element(screen.getByRole("button", { name: "Split" })).toBeDisabled();
  });
});
