import { create } from "zustand";
import type { Options } from "@/domain/diagram/build";
import { readTerraform } from "@/domain/terraform/read";
import type { Action, Snapshot } from "@/domain/terraform/types";

export type Mode = "plan" | "state";
export type View = "architecture" | "list" | "outputs";

export interface OpenFile {
  name: string;
  snapshot: Snapshot;
  sample: boolean;
}

interface Preview extends Options {
  files: Record<Mode, OpenFile | null>;
  mode: Mode;
  /** Grows with each file, so that a drawing of the last one is not taken for this one. */
  version: number;
  error: string | null;
  view: View;
  selected: string | null;
  only: Action | null;
  query: string;
  importing: boolean;
  /** Whether what stays the same is folded. Unless chosen, only in a crowded drawing. */
  folding: boolean | null;
  /** The folded cards that were opened. */
  opened: ReadonlySet<string>;
  /** Below the width of a desktop, the sidebar is opened by hand. */
  sidebar: boolean;
  open: (source: string, name: string, sample?: boolean) => void;
  show: (file: OpenFile) => void;
  switchTo: (mode: Mode) => void;
  set: (part: Partial<Omit<Preview, "files" | "mode" | "version" | "open" | "show" | "switchTo" | "set">>) => void;
}

const FRESH = { opened: new Set<string>() as ReadonlySet<string>, selected: null, only: null, query: "", error: null, sidebar: false };

/** Nothing here is written to storage: plans and states hold secrets. */
export const usePreview = create<Preview>((set, get) => ({
  ...FRESH,
  files: { plan: null, state: null },
  mode: "plan",
  version: 0,
  view: "architecture",
  importing: false,
  folding: null,
  grouping: "network",
  supporting: false,
  unchanged: true,
  open: (source, name, sample = false) => {
    try {
      get().show({ name, snapshot: readTerraform(source), sample });
    } catch (e) {
      set({ error: (e as Error).message, importing: true });
    }
  },
  show: (file) =>
    set((s) => {
      const { name, snapshot, sample } = file;
      // An own file never stands beside a sample, which would look like it belongs to it.
      const kept = (f: OpenFile | null) => (f?.sample ? null : f);
      const files =
        snapshot.kind === "state"
          ? { plan: kept(s.files.plan), state: file }
          : { plan: file, state: snapshot.prior ? { name: `Before ${name}`, snapshot: snapshot.prior, sample } : kept(s.files.state) };
      return { ...FRESH, files, mode: snapshot.kind, version: s.version + 1, view: "architecture", importing: false, supporting: false, unchanged: true, folding: null, grouping: "network" };
    }),
  switchTo: (mode) => set((s) => (s.files[mode] ? { ...FRESH, mode, version: s.version + 1, view: s.view === "outputs" ? "architecture" : s.view } : { importing: true, error: null })),
  set: (part) => set(part),
}));

export const useFile = () => usePreview((s) => s.files[s.mode]);
