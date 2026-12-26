import { create } from "zustand";
import type { Grouping, Options } from "@/domain/diagram/build";
import { readTerraform } from "@/domain/terraform/read";
import type { Action, Snapshot } from "@/domain/terraform/types";

export type View = "diagram" | "resources" | "outputs";

interface Preview extends Options {
  snapshot: Snapshot | null;
  name: string;
  /** Grows with each file, so that drawings of the last one are not taken for this one. */
  version: number;
  error: string | null;
  view: View;
  selected: string | null;
  /** Only these; empty means all. */
  only: Action[];
  query: string;
  /** Returns whether it could be read. */
  open: (source: string, name: string) => boolean;
  fail: (message: string | null) => void;
  close: () => void;
  select: (address: string | null) => void;
  toggle: (action: Action) => void;
  set: (part: Partial<Pick<Preview, "view" | "query" | "supporting" | "unchanged"> & { grouping: Grouping }>) => void;
}

/** Nothing here is written to storage: plans and states hold secrets. */
export const usePreview = create<Preview>((set) => ({
  snapshot: null,
  name: "",
  version: 0,
  error: null,
  view: "diagram",
  selected: null,
  only: [],
  query: "",
  grouping: "network",
  supporting: false,
  unchanged: true,
  open: (source, name) => {
    try {
      const snapshot = readTerraform(source);
      set((s) => ({ snapshot, name, version: s.version + 1, error: null, view: "diagram", selected: null, only: [], query: "", supporting: false, unchanged: true, grouping: "network" }));
      return true;
    } catch (e) {
      set({ error: (e as Error).message });
      return false;
    }
  },
  fail: (error) => set({ error }),
  close: () => set({ snapshot: null, error: null, selected: null }),
  select: (selected) => set({ selected }),
  toggle: (action) => set((s) => ({ only: s.only.includes(action) ? s.only.filter((a) => a !== action) : [...s.only, action] })),
  set: (part) => set(part),
}));
