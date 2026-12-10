import { useGT, useMessages } from "gt-react";
import { LayoutGridIcon } from "lucide-react";

import { isShape, PANE_SHAPES, type PaneShape } from "../../paneLayout.logic";
import { usePaneLayoutStore } from "../../paneLayoutStore";
import { Button } from "../ui/button";
import {
  Menu,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuTrigger,
} from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

/** A picture of the split, drawn from the shape's own numbers. */
function ShapeGlyph({ shape }: { shape: Pick<PaneShape, "cols" | "rows"> }) {
  return (
    <span
      aria-hidden
      className="grid size-4 shrink-0 gap-px"
      style={{
        gridTemplateColumns: `repeat(${shape.cols}, 1fr)`,
        gridTemplateRows: `repeat(${shape.rows}, 1fr)`,
      }}
    >
      {Array.from({ length: shape.cols * shape.rows }, (_, index) => (
        <span key={index} className="rounded-xs border border-current opacity-70" />
      ))}
    </span>
  );
}

/** Splits the window into panes. Lives with the panel toggles in the chat's top bar. */
export function LayoutMenu() {
  const gt = useGT();
  const m = useMessages();
  const layout = usePaneLayoutStore((state) => state.layout);
  const setShape = usePaneLayoutStore((state) => state.setShape);
  const label = gt({ context: "menu that splits the window into panes" })`Layout`;
  return (
    <span className="me-1 flex shrink-0 [-webkit-app-region:no-drag]">
      <Menu>
        <SharedTooltipTrigger
          render={
            <MenuTrigger
              render={<Button variant="ghost" size="icon-sm" />}
              aria-label={label}
              data-testid="pane-layout-menu"
            />
          }
          label={label}
          side="bottom"
        >
          <LayoutGridIcon className="size-4" />
        </SharedTooltipTrigger>
        <MenuPopup align="end">
          <MenuRadioGroup
            aria-label={label}
            value={PANE_SHAPES.findIndex((shape) => isShape(layout, shape))}
            onValueChange={(index: number) => {
              const shape = PANE_SHAPES[index];
              if (shape) setShape(shape);
            }}
          >
            {PANE_SHAPES.map((shape, index) => (
              <MenuRadioItem key={`${shape.cols}x${shape.rows}`} value={index} closeOnClick>
                <span className="flex items-center gap-2">
                  <ShapeGlyph shape={shape} />
                  <span className="min-w-0 flex-1 truncate">{m(shape.label)}</span>
                  <MenuRadioItemIndicator />
                </span>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuPopup>
      </Menu>
    </span>
  );
}
