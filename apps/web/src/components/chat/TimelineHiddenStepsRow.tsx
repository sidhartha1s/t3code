import { part, plural, useGT } from "gt-react";
import { use } from "react";
import { TimelineRowCtx, type TimelineRow } from "./timelineRowContext";

/** The results view's quiet line for a turn's hidden steps; a click shows or hides them. */
export function HiddenStepsTimelineRow({
  row,
}: {
  row: Extract<TimelineRow, { kind: "hidden-steps" }>;
}) {
  const gt = useGT();
  const ctx = use(TimelineRowCtx);
  return (
    <button
      type="button"
      aria-expanded={row.revealed}
      data-scroll-anchor-ignore
      onClick={() => ctx.onToggleResultsTurn(row.turnId)}
      className="cursor-pointer select-none rounded-md px-1 text-xs text-muted-foreground/70 tabular-nums transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
    >
      {row.revealed
        ? gt`${plural(
            { count: row.steps },
            { one: "Hide 1 step", other: part`Hide ${{ count: row.steps }} steps` },
          )}`
        : gt`${plural(
            { count: row.steps },
            {
              one: "1 step hidden",
              other: part`${{ count: row.steps }} steps hidden`,
            },
          )}`}
    </button>
  );
}
