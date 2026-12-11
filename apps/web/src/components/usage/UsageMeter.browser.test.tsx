import {
  EnvironmentId,
  ProviderDriverKind,
  UsageLimitSourceId,
  type UsageLimitSourceSnapshot,
} from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";

import "~/index.css";
import { render } from "../../../test/render";

const state = vi.hoisted(() => ({
  atom: Symbol("presentationsWithProvidersAtom"),
  sources: [] as UsageLimitSourceSnapshot[],
}));
vi.mock(import("../../state/presentation"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    environmentPresentations: {
      ...actual.environmentPresentations,
      presentationsWithProvidersAtom: state.atom as never,
    },
  };
});
vi.mock("@effect/atom-react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@effect/atom-react")>();
  return {
    ...actual,
    useAtomValue: (atom: unknown, ...rest: ReadonlyArray<unknown>) =>
      atom === state.atom
        ? new Map([
            [
              EnvironmentId.make("local"),
              {
                entry: { target: { label: "local" } },
                serverConfig: { providers: [], usageLimitSources: state.sources },
              },
            ],
          ])
        : (actual.useAtomValue as (...args: ReadonlyArray<unknown>) => unknown)(atom, ...rest),
  };
});

import { UsageMeter } from "./UsageMeter";

const checkedAt = "2026-12-10T12:00:00.000Z";
const hub = (
  accounts: ReadonlyArray<readonly [name: string, session: number, weekly: number]>,
): UsageLimitSourceSnapshot => ({
  id: UsageLimitSourceId.make("hub"),
  kind: "cliproxy",
  label: "Hub",
  checkedAt,
  accounts: accounts.map(([name, session, weekly]) => ({
    id: `${name}.json`,
    driver: ProviderDriverKind.make("claudeAgent"),
    usageLimits: {
      checkedAt,
      windows: [
        { id: "session", kind: "session", label: "Session", usedPercent: session },
        { id: "weekly", kind: "weekly", label: "Weekly", usedPercent: weekly },
      ],
    },
  })),
});

describe("UsageMeter", () => {
  it("shows a bar per account and the tightest account's room, linking to the usage page", async () => {
    state.sources = [
      hub([
        ["personal", 20, 10],
        ["work", 40, 85],
      ]),
    ];
    await using screen = await render(<UsageMeter />);
    const meter = screen.container.querySelector<HTMLAnchorElement>("[data-usage-meter]");
    expect(meter?.getAttribute("href")).toBe("/usage");
    expect(meter?.querySelectorAll("[aria-hidden] > span")).toHaveLength(2);
    expect(meter?.querySelector("span.tabular-nums")?.textContent).toBe("15% left");
    await expect.element(screen.getByRole("link", { name: "Usage limits" })).toBeVisible();
    expect(document.getElementById(meter!.getAttribute("aria-describedby")!)?.textContent).toBe(
      "personal: 80% left. work: 15% left",
    );
  });

  it("renders nothing when no account reports limits", async () => {
    state.sources = [];
    await using screen = await render(<UsageMeter />);
    expect(screen.container.innerHTML).toBe("");
  });
});
