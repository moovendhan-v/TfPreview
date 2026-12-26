import type { Shared } from "@/domain/share/codec";

/** What the VS Code extension and its panel say to each other. */
export type ToPanel = { type: "show" } & Shared;
export type FromPanel =
  | { type: "ready" }
  /** A picture to save, as base64. */
  | { type: "save"; name: string; data: string }
  /** How many shapes are on the screen, for the tests. */
  | { type: "drawn"; name: string; shapes: number };
