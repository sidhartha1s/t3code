import { ProviderDriverKind, type ServerProviderUsageWindow } from "@t3tools/contracts";
import type { LimitAccount } from "@t3tools/shared/usageLimits";
import { describe, expect, it } from "vite-plus/test";

import { limitTone, meterAccounts, tightestMeter } from "./UsageMeter.logic";

function window(
  id: string,
  usedPercent: number,
  extra: Partial<ServerProviderUsageWindow> = {},
): ServerProviderUsageWindow {
  return { id, kind: id === "session" ? "session" : "weekly", label: id, usedPercent, ...extra };
}

function account(key: string, windows: readonly ServerProviderUsageWindow[]): LimitAccount {
  return {
    key,
    driver: ProviderDriverKind.make("claudeAgent"),
    displayName: key,
    email: undefined,
    plan: undefined,
    accentColor: undefined,
    environments: [],
    sourceLabel: null,
    redeem: null,
    limits: { checkedAt: "2026-12-10T12:00:00.000Z", windows },
  };
}

const summary = (accounts: readonly LimitAccount[]) =>
  meterAccounts(accounts).map((meter) => [meter.account.key, meter.tightest.id, meter.left]);

describe("meterAccounts", () => {
  it("picks the window with the least left, whatever its kind", () => {
    expect(
      summary([
        account("work", [window("session", 40), window("weekly", 92)]),
        account("personal", [window("session", 75), window("weekly", 30)]),
      ]),
    ).toEqual([
      ["work", "weekly", 8],
      ["personal", "session", 25],
    ]);
  });

  it("ignores a model-scoped window while an account-wide one exists", () => {
    expect(
      summary([
        account("work", [
          window("session", 20),
          window("weekly-opus", 100, { modelIds: ["claude-opus-4-1"] }),
        ]),
        account("scoped-only", [window("weekly-opus", 70, { modelIds: ["claude-opus-4-1"] })]),
      ]),
    ).toEqual([
      ["work", "session", 80],
      ["scoped-only", "weekly-opus", 30],
    ]);
  });

  it("keeps the accounts' order and leaves out accounts with no windows", () => {
    expect(
      summary([account("b", [window("session", 10)]), account("empty", []), account("a", [])]),
    ).toEqual([["b", "session", 90]]);
  });
});

describe("tightestMeter", () => {
  it("returns the account with the least left, the first on a tie", () => {
    const meters = meterAccounts([
      account("roomy", [window("session", 10)]),
      account("tight", [window("session", 85)]),
      account("also-tight", [window("weekly", 85)]),
    ]);
    expect(tightestMeter(meters)?.account.key).toBe("tight");
    expect(tightestMeter([])).toBeNull();
  });
});

describe("limitTone", () => {
  it("warns at 20% left and errors at 10% left", () => {
    expect([21, 20, 11, 10, 0].map((left) => limitTone(left))).toEqual([
      null,
      "warning",
      "warning",
      "error",
      "error",
    ]);
  });
});
