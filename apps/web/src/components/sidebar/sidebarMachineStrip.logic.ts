import type { HostResourcesSnapshot } from "@t3tools/contracts";

import { formatFixed } from "../../lib/formatBytes";
import { percentOf, summarizeHostStorage } from "../chat/ThreadDetailsMachineLoad.logic";
import type { UsageTone } from "../usage/UsageMeter.logic";

const GIB = 1024 ** 3;
const MEMORY_LOW_SHARE = 0.15;
const DISK_LOW_SHARE = 0.1;
const CPU_BUSY_PERCENT = 90;

export interface MachineStripReading {
  readonly value: string;
  /** Bar fill from 0 to 100: the share in use. */
  readonly usedPercent: number;
  readonly tone: UsageTone;
  readonly total: string | null;
}

/** One decimal while a tenth of a gigabyte still matters, so the number stays short and steady. */
function gigabytes(bytes: number): string {
  const value = bytes / GIB;
  return `${formatFixed(value, value < 9.95 ? 1 : 0)} GB`;
}

/** Amber once the free share falls below `lowShare`, red below half of it. */
function freeReading(free: number, total: number, lowShare: number): MachineStripReading | null {
  if (total <= 0) return null;
  const share = free / total;
  return {
    value: gigabytes(free),
    usedPercent: percentOf(1 - share),
    tone: share < lowShare / 2 ? "error" : share < lowShare ? "warning" : null,
    total: gigabytes(total),
  };
}

/** What the strip shows of a machine. A null reading is unknown. The disk is C:, else T3's own. */
export function readMachineStrip(snapshot: HostResourcesSnapshot) {
  const storage = summarizeHostStorage(snapshot);
  const systemDrive = storage?.disks.find((disk) => /^c:\\?$/i.test(disk.mount));
  const disk = systemDrive ?? storage?.primary;
  const cpu = snapshot.cpuUtilization === null ? null : percentOf(snapshot.cpuUtilization);
  return {
    cpu:
      cpu === null
        ? null
        : ({
            value: `${cpu}%`,
            usedPercent: cpu,
            tone: cpu >= CPU_BUSY_PERCENT ? "warning" : null,
            total: null,
          } satisfies MachineStripReading),
    memory: freeReading(snapshot.availableMemoryBytes, snapshot.totalMemoryBytes, MEMORY_LOW_SHARE),
    disk: disk ? freeReading(disk.freeBytes, disk.totalBytes, DISK_LOW_SHARE) : null,
    driveLetter: systemDrive ? "C:" : null,
  };
}
