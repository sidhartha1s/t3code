import type { HostResourcesSnapshot } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { readMachineStrip } from "./sidebarMachineStrip.logic";

const GIB = 1024 ** 3;
const snapshot = (over: Partial<HostResourcesSnapshot>): HostResourcesSnapshot => ({
  sampledAt: 0,
  cpuUtilization: 0.19,
  cpuCount: 20,
  availableMemoryBytes: 6.2 * GIB,
  totalMemoryBytes: 15.6 * GIB,
  diskFreeBytes: 400 * GIB,
  diskTotalBytes: 900 * GIB,
  disks: [
    { mount: "D:\\", freeBytes: 400 * GIB, totalBytes: 900 * GIB, isT3Storage: true },
    { mount: "C:\\", freeBytes: 79 * GIB, totalBytes: 476 * GIB },
  ],
  ...over,
});

describe("readMachineStrip", () => {
  it("shows what is free, on C: even when T3 keeps its data on another drive", () => {
    const { cpu, memory, disk, driveLetter } = readMachineStrip(snapshot({}));
    expect([cpu?.value, memory?.value, disk?.value, driveLetter]).toEqual([
      "19%",
      "6.2 GB",
      "79 GB",
      "C:",
    ]);
    expect(memory).toMatchObject({ usedPercent: 60, tone: null, total: "16 GB" });
  });

  it("turns amber, then red, as memory and C: run out", () => {
    const tones = (memoryGib: number, diskGib: number) => {
      const { memory, disk } = readMachineStrip(
        snapshot({
          availableMemoryBytes: memoryGib * GIB,
          disks: [{ mount: "C:\\", freeBytes: diskGib * GIB, totalBytes: 476 * GIB }],
        }),
      );
      return [memory?.tone, disk?.tone];
    };
    expect(tones(2.4, 48)).toEqual([null, null]);
    expect(tones(2.2, 47)).toEqual(["warning", "warning"]);
    expect(tones(1.1, 23)).toEqual(["error", "error"]);
  });

  it("reads T3's own volume on a machine without a C: drive", () => {
    const { disk, driveLetter } = readMachineStrip(snapshot({ disks: [] }));
    expect([disk?.value, driveLetter]).toEqual(["400 GB", null]);
  });
});
