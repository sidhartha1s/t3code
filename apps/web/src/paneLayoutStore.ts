import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { resolveStorage } from "./lib/storage";
import {
  applyShape,
  decodePaneLayout,
  SINGLE_PANE_LAYOUT,
  type PaneLayout,
  type PaneShape,
} from "./paneLayout.logic";

interface PaneLayoutStore {
  /** The window's split, kept across reloads. */
  readonly layout: PaneLayout;
  readonly setShape: (shape: Pick<PaneShape, "cols" | "rows">) => void;
}

export const usePaneLayoutStore = create<PaneLayoutStore>()(
  persist(
    (set) => ({
      layout: SINGLE_PANE_LAYOUT,
      setShape: (shape) => set((state) => ({ layout: applyShape(state.layout, shape) })),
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
