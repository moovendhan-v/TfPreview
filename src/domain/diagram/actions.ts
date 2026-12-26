import type { Action } from "@/domain/terraform/types";

export interface ActionStyle {
  /** What happens, as in "2 to destroy". */
  verb: string;
  /** Under a resource in the drawing. */
  label: string;
  light: string;
  dark: string;
}

/** The colours are those in globals.css; an exported picture needs them as values. */
export const ACTION: Record<Action, ActionStyle> = {
  delete: { verb: "destroy", label: "Destroy", light: "#dc2626", dark: "#f87171" },
  replace: { verb: "replace", label: "Replace", light: "#7e22ce", dark: "#c084fc" },
  update: { verb: "update", label: "Update", light: "#b45309", dark: "#fbbf24" },
  create: { verb: "create", label: "Create", light: "#15803d", dark: "#4ade80" },
  read: { verb: "read", label: "Read", light: "#0369a1", dark: "#38bdf8" },
  none: { verb: "unchanged", label: "Unchanged", light: "#52607a", dark: "#a3aec2" },
};
