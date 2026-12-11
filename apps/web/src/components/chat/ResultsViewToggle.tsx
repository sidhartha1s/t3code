import { T, useGT } from "gt-react";
import { useUiStateStore } from "../../uiStateStore";
import { Toggle, ToggleGroup } from "../ui/toggle-group";

/** Switches one chat between everything it did and only what it told the user. */
export function ResultsViewToggle({ threadKey }: { readonly threadKey: string }) {
  const gt = useGT();
  const results = useUiStateStore((state) => state.threadResultsViewByKey[threadKey] === true);
  const setThreadResultsView = useUiStateStore((state) => state.setThreadResultsView);
  return (
    <ToggleGroup
      aria-label={gt`Timeline view`}
      className="shrink-0 max-sm:hidden"
      value={[results ? "results" : "everything"]}
      onValueChange={(next) => {
        const value = next[0];
        if (value !== undefined) setThreadResultsView(threadKey, value === "results");
      }}
    >
      <Toggle value="everything">
        <T>Everything</T>
      </Toggle>
      <Toggle value="results">
        <T>Results</T>
      </Toggle>
    </ToggleGroup>
  );
}
