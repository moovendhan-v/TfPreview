export interface Palette {
  background: string;
  grid: string;
  card: string;
  border: string;
  shadow: string;
  text: string;
  muted: string;
  edge: string;
  group: string;
  groupBorder: string;
  accent: string;
}

export const PALETTES: Record<"light" | "dark", Palette> = {
  light: { background: "#fafafd", grid: "#d5d6e1", card: "#ffffff", border: "#dddfe7", shadow: "#272449", text: "#232432", muted: "#717585", edge: "#a1a4b5", group: "#f3f2fa", groupBorder: "#cfcde0", accent: "#8257ea" },
  dark: { background: "#0f1016", grid: "#2a2c38", card: "#191a23", border: "#33353f", shadow: "#000000", text: "#f0f0f6", muted: "#9a9eaf", edge: "#6d7185", group: "#14151d", groupBorder: "#363845", accent: "#a78bfa" },
};
