export type UsageTone = "error" | "warning" | null;

/** How close a limit window is to running out, from the percent it has left. */
export function limitTone(left: number): UsageTone {
  if (left <= 10) return "error";
  if (left <= 20) return "warning";
  return null;
}
