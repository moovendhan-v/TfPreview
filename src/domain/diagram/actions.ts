import type { Action } from "@/domain/terraform/types";

export interface ActionStyle {
  label: string;
  /** Its sign, drawn around 0,0 in a square of 10. */
  sign: string;
  /** Text and background, in the light and in the dark. The same as in globals.css; an exported picture needs them as values. */
  light: [ink: string, wash: string];
  dark: [ink: string, wash: string];
}

export const ACTION: Record<Action, ActionStyle> = {
  create: { label: "Create", sign: "M-4 0H4M0-4V4", light: ["#078357", "#def8ec"], dark: ["#4ade9e", "#0f3326"] },
  update: { label: "Update", sign: "M-4.5 1C-3-2.4-1.4-2.4 0 0S3 2.4 4.5-1", light: ["#2264ce", "#e6f0ff"], dark: ["#82b1ff", "#172c4f"] },
  replace: { label: "Replace", sign: "M-4.5-2.2H4.2M2-4.5 4.4-2.2 2 0M4.5 2.6H-4.2M-2 .3-4.4 2.6-2 4.9", light: ["#a56005", "#fff1d5"], dark: ["#fbbf4d", "#3d2c0d"] },
  delete: { label: "Destroy", sign: "M-4 0H4", light: ["#c83245", "#ffe6e9"], dark: ["#ff8c9a", "#431a22"] },
  read: { label: "Read", sign: "M-3.2 3.2 3.2-3.2M-1.8-3.4H3.4V1.8", light: ["#653fd3", "#eeeaff"], dark: ["#b5a1ff", "#2b2350"] },
  none: { label: "Unchanged", sign: "M-4-1.8H4M-4 1.8H4", light: ["#696e7d", "#eff0f4"], dark: ["#a7acbb", "#272931"] },
};

/** What a state calls a resource, which has no action. */
export const CURRENT = { label: "Current", sign: "M-.6 0H.6" };
export const labelOf = (action: Action, kind: "plan" | "state") => (kind === "state" ? CURRENT : ACTION[action]);
