import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";

import { resolveStorage } from "./lib/storage";
import {
  applyShape,
  closePane,
  decodePaneLayout,
  followMainChat,
  openInPane,
  setPane,
  SINGLE_PANE_LAYOUT,
  type PaneCellAt,
  type PaneLayout,
  type PaneShape,
} from "./paneLayout.logic";

interface PaneLayoutStore {
  /** The window's split, kept across reloads. */
  readonly layout: PaneLayout;
  readonly setShape: (shape: Pick<PaneShape, "cols" | "rows">) => void;
  /** The thread the route shows; not kept, since the route itself comes back on reload. */
  readonly main: ScopedThreadRef | null;
  readonly closePane: (at: PaneCellAt) => void;
  /** Tells the layout the route's thread, so a chat taken from a pane trades places with it. */
  readonly showMain: (mainRef: ScopedThreadRef | null) => void;
}

const STORAGE_KEY = "t3code:pane-layout:v2";
/** The grid layout's key. Read until a columns layout is saved, and left for older builds. */
const GRID_STORAGE_KEY = "t3code:pane-layout:v1";

function layoutStorage(): StateStorage {
  const storage = resolveStorage(typeof window !== "undefined" ? window.localStorage : undefined);
  return {
    getItem: (name) => storage.getItem(name) ?? storage.getItem(GRID_STORAGE_KEY),
    setItem: (name, value) => storage.setItem(name, value),
    removeItem: (name) => storage.removeItem(name),
  };
}

export const usePaneLayoutStore = create<PaneLayoutStore>()(
  persist(
    (set) => ({
      layout: SINGLE_PANE_LAYOUT,
      main: null,
      setShape: (shape) => set((state) => ({ layout: applyShape(state.layout, shape) })),
      closePane: (at) => set((state) => ({ layout: closePane(state.layout, at) })),
      showMain: (mainRef) =>
        set((state) => ({
          main: mainRef,
          layout: followMainChat(state.layout, state.main, mainRef),
        })),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(layoutStorage),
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
 * Opens a thread in a pane: in the cell at `at` for a pick in an empty cell, and without one where
 * "Open in pane" puts it, the first empty cell or a new column at the right end. Nothing changes
 * for a thread that is on screen already.
 */
export function openThreadInPane(threadRef: ScopedThreadRef, at?: PaneCellAt) {
  const { layout, main } = usePaneLayoutStore.getState();
  usePaneLayoutStore.setState({
    layout: at ? setPane(layout, at, threadRef) : openInPane(layout, threadRef, main),
  });
}
