import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import { type LimitAccount, remainingPercent } from "@t3tools/shared/usageLimits";

export type UsageTone = "error" | "warning" | null;

/** How close a limit window is to running out: the percent it has left, or use ahead of its pace. */
export function limitTone(left: number, ahead = false): UsageTone {
  if (left <= 10) return "error";
  if (left <= 20 || ahead) return "warning";
  return null;
}

export interface MeterAccount {
  readonly account: LimitAccount;
  /** The window that stops the account first. */
  readonly tightest: ServerProviderUsageWindow;
  readonly left: number;
}

/**
 * Each account with its tightest window, in the accounts' order. A window scoped to some models
 * stops only those models, so it counts only when the account reports no account-wide window.
 */
export function meterAccounts(accounts: readonly LimitAccount[]): readonly MeterAccount[] {
  return accounts.flatMap((account) => {
    const windows = account.limits.windows;
    const accountWide = windows.filter((window) => !window.modelIds?.length);
    let tightest: ServerProviderUsageWindow | null = null;
    for (const window of accountWide.length > 0 ? accountWide : windows) {
      if (tightest === null || remainingPercent(window) < remainingPercent(tightest)) {
        tightest = window;
      }
    }
    return tightest ? [{ account, tightest, left: remainingPercent(tightest) }] : [];
  });
}

/** The account closest to its limit; the first listed wins a tie. */
export function tightestMeter(meters: readonly MeterAccount[]): MeterAccount | null {
  let tightest: MeterAccount | null = null;
  for (const meter of meters) {
    if (tightest === null || meter.left < tightest.left) tightest = meter;
  }
  return tightest;
}
