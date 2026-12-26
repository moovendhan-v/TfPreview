import type { ELK, ElkExtendedEdge, ElkNode } from "elkjs/lib/elk-api";
import type { Diagram, DiagramNode } from "@/domain/diagram/types";
import { CARD, cardWidth, groupHeader, textWidth } from "./size";
import type { Point, Scene } from "./types";

let elk: Promise<ELK> | null = null;
const engine = () => (elk ??= import("elkjs/lib/elk.bundled.js").then((m) => new m.default()));

const PADDING = 24;
/** Between parts that nothing connects. */
const GAP = 40;

/** Cards without any connection would form one long column. These pairs, which are not drawn, put them into rows. */
function rows(d: Diagram): [string, string][] {
  const connected = new Set(d.edges.flatMap((e) => [e.from, e.to]));
  const alone = new Map<string | undefined, DiagramNode[]>();
  for (const n of d.nodes) if (!connected.has(n.id)) alone.set(n.parent, [...(alone.get(n.parent) ?? []), n]);
  return [...alone.values()].flatMap((list) => {
    const across = Math.max(1, Math.round(Math.sqrt(list.length * 0.8)));
    return list.flatMap((n, i): [string, string][] => ((i + 1) % across && list[i + 1] ? [[n.id, list[i + 1].id]] : []));
  });
}

/** How large it can be shown on an ordinary screen. */
const fits = (s: { width: number; height: number }) => Math.min(1100 / s.width, 620 / s.height, 1);

/** The parts that no edge connects, each with its frames. */
function parts(d: Diagram): Diagram[] {
  const up = new Map([...d.groups, ...d.nodes].map((x) => [x.id, x.parent ?? x.id]));
  const top = (id: string): string => {
    let at = id;
    while (up.get(at)! !== at) at = up.get(at)!;
    up.set(id, at);
    return at;
  };
  for (const e of d.edges) up.set(top(e.from), top(e.to));
  const found = new Map<string, Diagram>();
  const part = (id: string) => {
    const key = top(id);
    if (!found.has(key)) found.set(key, { groups: [], nodes: [], edges: [] });
    return found.get(key)!;
  };
  for (const g of d.groups) part(g.id).groups.push(g);
  for (const n of d.nodes) part(n.id).nodes.push(n);
  for (const e of d.edges) part(e.from).edges.push(e);
  return [...found.values()];
}

/** Left to right, unless that gets so wide that nothing could be read and top to bottom fits better. */
async function draw(d: Diagram): Promise<Scene> {
  if (d.nodes.length === 1 && !d.groups.length) {
    const size = { x: 0, y: 0, width: cardWidth(d.nodes[0]), height: CARD.height };
    return { ...size, nodes: [{ ...d.nodes[0], ...size }], groups: [], edges: [] };
  }
  const right = await arrange(d, false);
  if (fits(right) > 0.75 || right.width < right.height * 1.8) return right;
  const down = await arrange(d, true);
  return fits(down) > fits(right) * 1.15 ? down : right;
}

/** Side by side in rows no wider than this, the tallest first. */
function shelves(scenes: Scene[], width: number): { at: Point[]; width: number; height: number } {
  let [x, y, row, widest] = [0, 0, 0, 0];
  const at = scenes.map((s) => {
    if (x && x + s.width > width) [x, y, row] = [0, y + row + GAP, 0];
    const here = { x: x + PADDING, y: y + PADDING };
    x += s.width + GAP;
    row = Math.max(row, s.height);
    widest = Math.max(widest, x - GAP);
    return here;
  });
  return { at, width: widest + 2 * PADDING, height: y + row + 2 * PADDING };
}

/** Lays out each connected part and packs them to the shape of a screen. */
export async function layoutGraph(d: Diagram): Promise<Scene> {
  const scenes = (await Promise.all(parts(d).map(draw))).sort((a, b) => b.height - a.height);
  const widest = Math.max(0, ...scenes.map((s) => s.width));
  const area = scenes.reduce((sum, s) => sum + (s.width + GAP) * (s.height + GAP), 0);
  // Compared by their size without a limit, so that small drawings get the better shape too.
  const scale = (p: { width: number; height: number }) => Math.min(1100 / p.width, 620 / p.height);
  const packed = [1, 1.2, 1.4, 1.7, 2, 2.4].map((k) => shelves(scenes, Math.max(widest, Math.sqrt(area) * k))).reduce((a, b) => (scale(b) > scale(a) ? b : a));
  const all: Scene = { x: 0, y: 0, width: packed.width, height: packed.height, nodes: [], groups: [], edges: [] };
  scenes.forEach((s, i) => {
    const move = <T extends Point>(p: T): T => ({ ...p, x: p.x + packed.at[i].x, y: p.y + packed.at[i].y });
    all.nodes.push(...s.nodes.map(move));
    all.groups.push(...s.groups.map(move));
    all.edges.push(...s.edges.map((e) => ({ ...e, points: e.points.map(move), labelAt: e.labelAt && move(e.labelAt) })));
  });
  return all;
}

/** Layered layout (ELK) with nested groups and right-angled edges. */
async function arrange(d: Diagram, down: boolean): Promise<Scene> {
  const spacing = {
    "elk.spacing.nodeNode": "36",
    "elk.layered.spacing.nodeNodeBetweenLayers": down ? "52" : "60",
    "elk.spacing.edgeNode": "20",
    "elk.spacing.edgeEdge": "14",
    // A service stands in the middle of what it leads to.
    "elk.layered.nodePlacement.favorStraightEdges": "false",
    "elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED",
  };
  const port = (id: string, side: string, x: number, y: number) => ({ id, x, y, width: 0, height: 0, layoutOptions: { "elk.port.side": side } });
  const card = (n: DiagramNode): ElkNode => {
    const width = cardWidth(n);
    // One point where everything arrives and one where everything leaves.
    return { id: n.id, width, height: CARD.height, ports: down ? [port(`${n.id}:in`, "NORTH", width / 2, 0), port(`${n.id}:out`, "SOUTH", width / 2, CARD.height)] : [port(`${n.id}:in`, "WEST", 0, CARD.height / 2), port(`${n.id}:out`, "EAST", width, CARD.height / 2)], layoutOptions: { "elk.portConstraints": "FIXED_POS" } };
  };
  const build = (parent: string | undefined): ElkNode[] => [
    ...d.groups
      .filter((g) => g.parent === parent)
      .map((g) => ({
        id: g.id,
        children: build(g.id),
        layoutOptions: { ...spacing, "elk.padding": "[top=54,left=24,bottom=24,right=24]", "elk.nodeSize.constraints": "MINIMUM_SIZE", "elk.nodeSize.minimum": `(${Math.max(140, groupHeader(g) + 20)}, 90)` },
      })),
    ...d.nodes.filter((n) => n.parent === parent).map(card),
  ];

  const edges: { from: string; to: string; label?: string }[] = [...d.edges, ...(down ? [] : rows(d)).map(([from, to]) => ({ from, to }))];
  const root: ElkNode = {
    id: "__root",
    children: build(undefined),
    edges: edges.map((e, i) => ({
      id: `e${i}`,
      sources: [`${e.from}:out`],
      targets: [`${e.to}:in`],
      labels: e.label ? [{ text: e.label, width: textWidth(e.label, 12) + 12, height: 20 }] : [],
    })),
    layoutOptions: {
      ...spacing,
      "elk.algorithm": "layered",
      "elk.direction": down ? "DOWN" : "RIGHT",
      "elk.edgeRouting": "ORTHOGONAL",
      // What leaves a service leaves it as one line, and what arrives does too.
      "elk.layered.mergeEdges": "true",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
      "elk.padding": "[top=0,left=0,bottom=0,right=0]",
    },
  };
  const out = await (await engine()).layout(root);

  const scene: Scene = { x: 0, y: 0, width: out.width ?? 0, height: out.height ?? 0, nodes: [], groups: [], edges: [] };
  const groups = new Map(d.groups.map((g) => [g.id, g]));
  const nodes = new Map(d.nodes.map((n) => [n.id, n]));
  const origin = new Map<string, Point>([["__root", { x: 0, y: 0 }]]);
  const walk = (parent: ElkNode, at: Point) => {
    for (const c of parent.children ?? []) {
      const box = { x: at.x + (c.x ?? 0), y: at.y + (c.y ?? 0), width: c.width ?? 0, height: c.height ?? 0 };
      origin.set(c.id, box);
      const group = groups.get(c.id);
      if (group) scene.groups.push({ ...group, ...box });
      else scene.nodes.push({ ...nodes.get(c.id)!, ...box });
      walk(c, box);
    }
  };
  walk(out, { x: 0, y: 0 });

  for (const e of (out.edges ?? []) as (ElkExtendedEdge & { container?: string })[]) {
    const edge = d.edges[Number(e.id.slice(1))];
    const s = e.sections?.[0];
    if (!edge || !s) continue;
    // ELK reports edge coordinates relative to the container it assigns the edge to.
    const at = origin.get(e.container ?? "__root") ?? { x: 0, y: 0 };
    const move = (p: Point) => ({ x: p.x + at.x, y: p.y + at.y });
    const label = e.labels?.[0];
    scene.edges.push({
      ...edge,
      points: [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map(move),
      labelAt: label ? move({ x: (label.x ?? 0) + (label.width ?? 0) / 2, y: (label.y ?? 0) + (label.height ?? 0) / 2 }) : undefined,
    });
  }
  return scene;
}
