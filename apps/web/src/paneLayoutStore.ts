import type { ScopedThreadRef } from "@t3tools/contracts";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";

import { resolveStorage } from "./lib/storage";
import {
  applyShape,
  clearPane,
  decodePaneLayout,
  firstEmptyCell,
  followMainChat,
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
  readonly clearPane: (at: PaneCellAt) => void;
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
      clearPane: (at) => set((state) => ({ layout: clearPane(state.layout, at) })),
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
 * Opens a thread in a pane, from anywhere: a menu item, a pick in an empty cell. Leave `at` out
 * for the first empty pane. False when nothing changed: no such or no empty pane, or the thread is
 * in a pane already.
 */
export function openThreadInPane(threadRef: ScopedThreadRef, at?: PaneCellAt): boolean {
  const { layout } = usePaneLayoutStore.getState();
  const next = setPane(layout, at ?? firstEmptyCell(layout), threadRef);
  if (next === layout) return false;
  usePaneLayoutStore.setState({ layout: next });
  return true;
}
