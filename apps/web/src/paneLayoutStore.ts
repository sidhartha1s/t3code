import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { resolveStorage } from "./lib/storage";
import {
  applyShape,
  clearPane,
  decodePaneLayout,
  followMainChat,
  setPane,
  SINGLE_PANE_LAYOUT,
  type PaneLayout,
  type PaneShape,
} from "./paneLayout.logic";

interface PaneLayoutStore {
  /** The window's split, kept across reloads. */
  readonly layout: PaneLayout;
  readonly setShape: (shape: Pick<PaneShape, "cols" | "rows">) => void;
  /** The thread the route shows; not kept, since the route itself comes back on reload. */
  readonly main: ScopedThreadRef | null;
  readonly clearPane: (index: number) => void;
  /** Tells the layout the route's thread, so a chat taken from a pane trades places with it. */
  readonly showMain: (mainRef: ScopedThreadRef | null) => void;
}

export const usePaneLayoutStore = create<PaneLayoutStore>()(
  persist(
    (set) => ({
      layout: SINGLE_PANE_LAYOUT,
      main: null,
      setShape: (shape) => set((state) => ({ layout: applyShape(state.layout, shape) })),
      clearPane: (index) => set((state) => ({ layout: clearPane(state.layout, index) })),
      showMain: (mainRef) =>
        set((state) => ({
          main: mainRef,
          layout: followMainChat(state.layout, state.main, mainRef),
        })),
    }),
    {
      name: "t3code:pane-layout:v1",
      storage: createJSONStorage(() =>
        resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined),
      ),
      partialize: (state) => ({ layout: state.layout }),
      merge: (persisted, current) => ({
        ...current,
        layout: decodePaneLayout(
          typeof persisted === "object" && persisted !== null && "layout" in persisted
            ? persisted.layout
            : undefined,
        ),
      }),
    },
  ),
);

/**
 * Opens a thread in a pane, from anywhere: a menu item, a drop, a pick in an empty cell. `cell`
 * counts the window's cells in reading order, where 0 is the main chat and so not a pane; leave
 * it out for the first empty pane. False when nothing changed: no such or no empty pane, or the
 * thread is in a pane already.
 */
export function openThreadInPane(threadRef: ScopedThreadRef, cell?: number): boolean {
  const { layout } = usePaneLayoutStore.getState();
  const next = setPane(
    layout,
    cell === undefined ? layout.panes.indexOf(null) : cell - 1,
    threadRef,
  );
  if (next === layout) return false;
  usePaneLayoutStore.setState({ layout: next });
  return true;
}
