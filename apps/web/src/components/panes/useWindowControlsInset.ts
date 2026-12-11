import { type RefObject, useLayoutEffect } from "react";

import { observeResize } from "~/lib/observeResize";

import type { PaneLayout } from "../../paneLayout.logic";
import { windowControlsOverlap } from "./paneGrid.logic";

const INSET = "--workspace-native-controls-inset";
const CONTROLS_RIGHT = "--workspace-controls-right";

/**
 * Keeps each cell's title bar clear of the desktop window's own buttons. Those sit over the top
 * right of the window, so over whichever column is scrolled there: a top-row cell reserves what it
 * overlaps, every other cell reserves nothing. A change of `layout` or `mainPanelOpen` moves cells,
 * so it measures again.
 */
export function useWindowControlsInset(
  hostRef: RefObject<HTMLElement | null>,
  split: boolean,
  layout: PaneLayout,
  mainPanelOpen: boolean,
) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the cells against the window's buttons after layout and on every sideways scroll or resize
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host || !split) return;
    const cells = () => [...host.querySelectorAll<HTMLElement>("[data-pane-cell]")];
    const probe = host.querySelector<HTMLElement>("[data-window-controls-probe]");
    const update = () => {
      // As wide as the window reserves for its buttons; nothing outside the desktop app.
      const controlsWidth = probe?.offsetWidth ?? 0;
      const windowRight = host.ownerDocument.documentElement.clientWidth;
      const overlaps = cells().map((cell) =>
        cell.dataset.paneCell?.endsWith(":0")
          ? windowControlsOverlap({
              cellRight: cell.getBoundingClientRect().right,
              windowRight,
              controlsWidth,
            })
          : 0,
      );
      cells().forEach((cell, index) => {
        cell.style.setProperty(INSET, `${overlaps[index]}px`);
        cell.style.setProperty(
          CONTROLS_RIGHT,
          `max(${overlaps[index]}px, calc(env(safe-area-inset-right) + 0.75rem))`,
        );
      });
    };
    update();
    host.addEventListener("scroll", update, { passive: true });
    const stopObserving = observeResize(host, update);
    return () => {
      host.removeEventListener("scroll", update);
      stopObserving();
      // Single lays the main chat out against the window again.
      for (const cell of cells()) {
        cell.style.removeProperty(INSET);
        cell.style.removeProperty(CONTROLS_RIGHT);
      }
    };
  }, [
    hostRef,
    split,
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- A new layout or panel state moves the cells without resizing the host, so they are measured again.
    layout,
    mainPanelOpen,
  ]);
}
