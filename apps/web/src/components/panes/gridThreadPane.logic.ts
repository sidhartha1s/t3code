import type { ThreadRouteRenderState } from "../../threadRoutes";

/** What a pane shows under its title bar; `gone` gives the cell up. */
export type PaneBody =
  | "gone"
  | "hidden"
  | "mainCell"
  | "besideMain"
  | "loadFailed"
  | "waiting"
  | "poppedOut"
  | "chat";

/**
 * Only a thread that is gone (deleted or archived) gives up its pane. One a tag filter hides keeps
 * the pane and is back once the filter is off.
 */
export function resolvePaneBody(input: {
  readonly renderState: ThreadRouteRenderState;
  /** The environment's shell lists the thread. */
  readonly listed: boolean;
  readonly hiddenByTagFilter: boolean;
  readonly inMainCell: boolean;
  readonly besideMain: boolean;
  readonly loadFailed: boolean;
  readonly poppedOut: boolean;
}): PaneBody {
  if (input.renderState === "missing") return "gone";
  if (input.hiddenByTagFilter) return "hidden";
  if (input.inMainCell) return "mainCell";
  if (input.besideMain) return "besideMain";
  if (!input.listed && input.loadFailed) return "loadFailed";
  if (!input.listed && (input.renderState === "loading" || input.renderState === "failed")) {
    return "waiting";
  }
  return input.poppedOut ? "poppedOut" : "chat";
}
