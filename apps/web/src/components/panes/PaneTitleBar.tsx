import { useGT } from "gt-react";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "~/lib/utils";

import { isElectron } from "../../env";
import { Button } from "../ui/button";

/** The slim bar on top of a pane: what the pane shows, then its close button. */
export function PaneTitleBar(props: {
  /** At the top of its column, where the bar is part of the desktop window's title bar. */
  readonly topRow: boolean;
  readonly onClose: () => void;
  readonly children?: ReactNode;
}) {
  const gt = useGT();
  return (
    <header
      className={cn(
        "flex h-9 shrink-0 items-center gap-1.5 border-b border-border/60 pr-1.5 pl-3",
        props.topRow && isElectron && "drag-region wco:h-(--workspace-topbar-height)",
      )}
    >
      {props.children}
      <Button
        variant="ghost-muted"
        size="icon-xs"
        aria-label={gt`Close pane`}
        // Clear of the desktop window's own buttons by what the cell says they cover.
        className="ms-auto wco:mr-(--workspace-native-controls-inset)"
        onClick={props.onClose}
      >
        <XIcon />
      </Button>
    </header>
  );
}
