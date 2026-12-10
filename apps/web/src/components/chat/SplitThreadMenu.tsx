import type { ScopedThreadRef } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { Columns2Icon } from "lucide-react";

import { useRightPanelStore } from "../../rightPanelStore";
import { useQuietThreadShells } from "../../state/entities";
import { Button } from "../ui/button";
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { selectSplitCandidates } from "./SplitThreadMenu.logic";

/** The header's Split button: pick a recent thread to open beside the one on screen. */
export function SplitThreadMenu({ hostRef }: { readonly hostRef: ScopedThreadRef | null }) {
  const gt = useGT();
  const candidates = selectSplitCandidates(useQuietThreadShells(), hostRef);
  return (
    <Menu>
      <MenuTrigger
        disabled={hostRef === null || candidates.length === 0}
        render={
          <Button
            size="sm"
            variant="ghost"
            className="shrink-0 [-webkit-app-region:no-drag]"
            data-testid="split-thread-menu"
          />
        }
      >
        <Columns2Icon className="mr-1.5 size-4" />
        {gt`Split`}
      </MenuTrigger>
      <MenuPopup side="bottom" align="end" width="content">
        <MenuGroup>
          <MenuGroupLabel>{gt`Open beside this thread`}</MenuGroupLabel>
          {candidates.map((thread) => (
            <MenuItem
              key={thread.id}
              data-testid="split-thread-menu-item"
              onClick={() => {
                if (hostRef !== null) useRightPanelStore.getState().openThread(hostRef, thread.id);
              }}
            >
              <span className="max-w-72 min-w-0 truncate">{thread.title}</span>
            </MenuItem>
          ))}
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}
