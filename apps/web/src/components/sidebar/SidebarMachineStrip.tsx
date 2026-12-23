import { useAtomValue } from "@effect/atom-react";
import { useGT } from "gt-react";
import { memo } from "react";

import { useLiveHostResources } from "../../hooks/useLiveHostResources";
import { cn } from "../../lib/utils";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { type MachineStripReading, readMachineStrip } from "./sidebarMachineStrip.logic";

/** This machine's CPU, free memory and free disk, in view at the foot of the sidebar. */
export const SidebarMachineStrip = memo(function SidebarMachineStrip() {
  const gt = useGT();
  const environmentId = useAtomValue(localEnvironmentIdAtom);
  const snapshot = useLiveHostResources(environmentId);
  if (environmentId === null) return null;
  const strip = snapshot === null ? null : readMachineStrip(snapshot);
  return (
    <div
      role="group"
      aria-label={gt`Machine load`}
      data-testid="sidebar-machine-strip"
      className="grid grid-cols-3 gap-2 border-t border-sidebar-border/60 px-2 pt-2"
    >
      <StripCell label={gt({ context: "machine load row label" })`CPU`} reading={strip?.cpu} />
      <StripCell
        label={gt({ context: "free memory, keep it very short" })`RAM free`}
        reading={strip?.memory}
      />
      <StripCell
        label={
          strip?.driveLetter === null
            ? gt({ context: "free disk space, keep it very short" })`Disk free`
            : gt({ context: "free space on the C: drive, keep it very short" })`C: free`
        }
        reading={strip?.disk}
      />
    </div>
  );
});

/** Keeps its height and width without a reading, so the sidebar never shifts. */
function StripCell({
  label,
  reading,
}: {
  readonly label: string;
  readonly reading: MachineStripReading | null | undefined;
}) {
  const gt = useGT();
  const value = reading?.value ?? "–";
  const detail = reading?.total ? gt`${{ value }} of ${{ total: reading.total }}` : value;
  return (
    <SharedTooltipTrigger
      render={<div aria-label={`${label}: ${detail}`} role="img" className="min-w-0" />}
      label={`${label}: ${detail}`}
    >
      <span className="block truncate text-3xs text-sidebar-muted-foreground">{label}</span>
      <span
        className={cn(
          "block truncate text-xs font-medium tabular-nums text-sidebar-foreground",
          reading?.tone === "warning" && "text-warning-foreground",
          reading?.tone === "error" && "text-error-foreground",
        )}
      >
        {value}
      </span>
      <span className="relative mt-1 block h-[3px] rounded-full bg-muted-foreground/30 dark:bg-muted-foreground/20">
        <span
          className={cn(
            "absolute inset-y-0 left-0 rounded-full bg-muted-foreground",
            reading?.tone === "warning" && "bg-warning",
            reading?.tone === "error" && "bg-error",
          )}
          style={{ width: `${reading?.usedPercent ?? 0}%` }}
        />
      </span>
    </SharedTooltipTrigger>
  );
}
