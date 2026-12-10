import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { EnvironmentLookup } from "@t3tools/client-runtime/state/thread-list";
import {
  DECK_KEYBINDING_COMMANDS,
  type DeckKeybindingCommand,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import { useEffect, useEffectEvent } from "react";

import { isCommandPaletteOpen } from "../../commandPaletteBus";
import { canOpenThreadInPanel } from "../../lib/sideChatPane";
import { useRightPanelStore } from "../../rightPanelStore";
import {
  type CommandHandlers,
  isInsideKeybindingCapture,
  registerCommands,
  registerMenuAction,
} from "../../shortcuts/dispatcher";
import { useUiStateStore } from "../../uiStateStore";
import { resolveDeckTarget } from "./SidebarDeckShortcuts.logic";
import { needsYouLastVisitedAt } from "./SidebarNeedsYou.logic";

/**
 * Wires the Deck commands to the keyboard and, by the command's name, to `dispatchMenuAction`
 * (the command palette's rows), acting on the Needs you list and Moving dock the sidebar shows.
 */
export function useDeckShortcuts(input: {
  readonly threads: readonly EnvironmentThreadShell[];
  readonly now: string;
  readonly delegatedUnderParent: ReadonlySet<string>;
  readonly environments: EnvironmentLookup;
  readonly routeThreadRef: ScopedThreadRef | null;
  readonly navigateToThread: (threadRef: ScopedThreadRef) => void;
}) {
  const run = useEffectEvent((command: DeckKeybindingCommand): boolean => {
    const { routeThreadRef } = input;
    const target = resolveDeckTarget({
      command,
      threads: input.threads,
      now: input.now,
      delegatedUnderParent: input.delegatedUnderParent,
      environments: input.environments,
      lastVisitedAt: needsYouLastVisitedAt(useUiStateStore.getState().threadLastVisitedAtById),
      current: routeThreadRef,
      canOpenBeside: (thread) =>
        canOpenThreadInPanel(scopeThreadRef(thread.environmentId, thread.id), routeThreadRef),
    });
    if (target === null) return false;
    if (command === "deck.needsYou.openBeside" && routeThreadRef !== null) {
      useRightPanelStore.getState().openThread(routeThreadRef, target.id);
    } else {
      input.navigateToThread(scopeThreadRef(target.environmentId, target.id));
    }
    return true;
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers the Deck commands with the app's shortcut dispatcher once; `run` reads the current lists
  useEffect(() => {
    const commands: CommandHandlers = {};
    for (const command of DECK_KEYBINDING_COMMANDS) {
      commands[command] = (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) run(command);
      };
    }
    const disposers = [
      // Captured, so the composer and other focused widgets cannot swallow the chord first.
      registerCommands(commands, {
        capture: true,
        when: (event) => !isCommandPaletteOpen() && !isInsideKeybindingCapture(event.target),
      }),
      ...DECK_KEYBINDING_COMMANDS.map((command) => registerMenuAction(command, () => run(command))),
    ];
    return () => {
      for (const dispose of disposers) dispose();
    };
  }, []);
}
