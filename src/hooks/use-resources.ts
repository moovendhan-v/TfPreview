import { useMemo } from "react";
import { ACTIONS, type Action, type Resource } from "@/domain/terraform/types";
import { usePreview } from "@/stores/preview";

const NONE: Resource[] = [];

export function useSnapshot() {
  const snapshot = usePreview((s) => s.snapshot);
  const resources = snapshot?.resources ?? NONE;
  return useMemo(() => {
    const counts = Object.fromEntries(ACTIONS.map((a) => [a, 0])) as Record<Action, number>;
    for (const r of resources) if (r.mode === "managed" || r.action !== "none") counts[r.action]++;
    return { snapshot, resources, counts, byAddress: new Map(resources.map((r) => [r.address, r])) };
  }, [snapshot, resources]);
}

/** What the filters let through, the most dangerous first. */
export function useFiltered(): Resource[] {
  const { resources } = useSnapshot();
  const only = usePreview((s) => s.only);
  const query = usePreview((s) => s.query);
  return useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return resources
      .filter((r) => (!only.length || only.includes(r.action)) && words.every((w) => r.address.toLowerCase().includes(w)))
      .sort((a, b) => ACTIONS.indexOf(a.action) - ACTIONS.indexOf(b.action) || a.address.localeCompare(b.address));
  }, [resources, only, query]);
}
