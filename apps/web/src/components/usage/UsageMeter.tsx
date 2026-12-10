import { useAtomValue } from "@effect/atom-react";
import { collectLimitAccounts, usageLimitDisplayPercent } from "@t3tools/shared/usageLimits";
import { Link } from "@tanstack/react-router";
import { msg, useGT, useMessages } from "gt-react";
import { useId } from "react";

import { useHiddenNavigationEntries } from "../../hooks/useHiddenNavigationEntries";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { environmentPresentations } from "../../state/presentation";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { LimitWindows } from "./UsageLimits";
import { LimitAccountHeading } from "./UsageLimitsPooled";
import { limitTone, meterAccounts, tightestMeter, type UsageTone } from "./UsageMeter.logic";
import { limitAccountName } from "./usageProviders";

const TITLE = msg("Usage limits");

const BAR_TONE: Record<"error" | "warning" | "none", string> = {
  error: "bg-error",
  warning: "bg-warning",
  none: "bg-foreground/80",
};
const TEXT_TONE: Record<"error" | "warning" | "none", string> = {
  error: "text-error-foreground",
  warning: "text-warning-foreground",
  none: "text-muted-foreground",
};
const toneKey = (tone: UsageTone) => tone ?? "none";

/** One bar per account with limits, filled to its tightest window; hover lists every window. */
export function UsageMeter() {
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const [hiddenEntries] = useHiddenNavigationEntries();
  const nowMinute = useNowMinute();
  const descriptionId = useId();
  const gt = useGT();
  const m = useMessages();
  const meters = meterAccounts(collectLimitAccounts(presentations));
  const headline = tightestMeter(meters);
  if (headline === null || hiddenEntries.includes("usage")) return null;

  const now = Date.parse(`${nowMinute}:00Z`);
  const shown = (left: number) => usageLimitDisplayPercent(left, showUsed);
  const describe = (label: string, left: number) =>
    showUsed
      ? gt`${{ label }}: ${{ used: shown(left) }}% used`
      : gt`${{ label }}: ${{ remaining: left }}% left`;
  const headlineTone = toneKey(limitTone(headline.left));

  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        render={
          <Link
            to="/usage"
            aria-label={m(TITLE)}
            aria-describedby={descriptionId}
            data-usage-meter=""
            className="relative z-10 flex h-7 shrink-0 items-center gap-1.5 rounded-md px-1.5 outline-hidden ring-ring hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset data-popup-open:bg-accent [-webkit-app-region:no-drag]"
          />
        }
      >
        <span aria-hidden className="flex h-3.5 items-stretch gap-0.75">
          {meters.map((meter) => (
            <span
              key={meter.account.key}
              className="relative w-[3px] rounded-full bg-muted-foreground/30 dark:bg-muted-foreground/20"
            >
              <span
                className={cn(
                  "absolute inset-x-0 bottom-0 rounded-full",
                  BAR_TONE[toneKey(limitTone(meter.left))],
                )}
                style={{ height: `max(${shown(meter.left)}%, 3px)` }}
              />
            </span>
          ))}
        </span>
        <span
          aria-hidden
          className={cn("text-2xs font-medium tabular-nums", TEXT_TONE[headlineTone])}
        >
          {showUsed
            ? gt`${{ used: shown(headline.left) }}% used`
            : gt`${{ remaining: headline.left }}% left`}
        </span>
        <span id={descriptionId} hidden>
          {meters.map((meter) => describe(limitAccountName(meter.account), meter.left)).join(". ")}
        </span>
      </PopoverTrigger>
      <PopoverPopup side="bottom" align="start" width="lg" padding="compact" aria-label={m(TITLE)}>
        <div className="flex flex-col gap-3 py-1 text-xs">
          {meters.map((meter) => (
            <div key={meter.account.key} className="flex min-w-0 flex-col gap-1.5">
              <LimitAccountHeading account={meter.account} />
              <LimitWindows
                compact
                driver={meter.account.driver}
                accentColor={meter.account.accentColor}
                windows={meter.account.limits.windows}
                now={now}
              />
            </div>
          ))}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
