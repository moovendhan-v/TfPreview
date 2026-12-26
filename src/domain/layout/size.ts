/** Text width estimate; keeps layout usable outside a browser. */
export const textWidth = (s: string, size = 14) => Math.ceil(s.length * size * 0.56);

export const CARD = { height: 112, min: 216, max: 300, pad: 15, tile: 40 };
const NAME = 15;
const TYPE = 10.5;
const MONO = 0.61;

const boldWidth = (s: string) => Math.ceil(textWidth(s, NAME) * 1.04);
const room = CARD.pad * 2 + CARD.tile + 10;

export const cardWidth = (n: { label: string; note?: string }) =>
  Math.round(Math.min(CARD.max, Math.max(CARD.min, room + Math.max(boldWidth(n.label), (n.note?.length ?? 0) * TYPE * MONO))));

const cut = (s: string, fits: number) => (s.length > fits ? `${s.slice(0, Math.max(1, fits - 1))}…` : s);

/** What fits on a card of this width. */
export const cardText = (n: { label: string; note?: string }, width: number) => ({
  name: cut(n.label, Math.floor((width - room) / (NAME * 0.56 * 1.04) + 0.5)),
  type: cut(n.note ?? "", Math.floor((width - room) / (TYPE * MONO) + 0.5)),
});

export const groupHeader = (g: { label: string; icon?: string }) => Math.ceil(textWidth(g.label, 13) * 1.06) + (g.icon ? 28 : 0) + 20;
