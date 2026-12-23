import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, HostResourcesSnapshot } from "@t3tools/contracts";
import { AsyncResult, Atom } from "effect/reactivity";
import { useState } from "react";

import { environmentPresentations } from "../state/presentation";
import { serverEnvironment } from "../state/server";

const IDLE_HOST_RESOURCES_ATOM = Atom.make(
  AsyncResult.initial<HostResourcesSnapshot, never>(),
).pipe(Atom.withLabel("live-host-resources:idle"));

/**
 * CPU, memory and disk of an environment's machine, refreshed while mounted. Null before the first
 * sample, while disconnected and for a null environment.
 */
export function useLiveHostResources(
  environmentId: EnvironmentId | null,
): HostResourcesSnapshot | null {
  const result = useAtomValue(
    environmentId === null
      ? IDLE_HOST_RESOURCES_ATOM
      : serverEnvironment.liveHostResources({ environmentId, input: {} }),
  );
  const connected = useAtomValue(
    environmentPresentations.presentationsAtom,
    (presentations) =>
      environmentId !== null && presentations.get(environmentId)?.connection.phase === "connected",
  );
  // A reconnecting query keeps its last sample, also briefly after it reconnects. Live gauges
  // stay hidden until a sample newer than the one held when the connection dropped arrives.
  const sample = result._tag === "Success" ? result.value : null;
  const [staleSample, setStaleSample] = useState<typeof sample>(null);
  if (!connected && sample !== null && sample !== staleSample) setStaleSample(sample);
  return !connected || sample === staleSample ? null : sample;
}
