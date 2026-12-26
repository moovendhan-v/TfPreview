import type { Diagram, DiagramNode } from "@/domain/diagram/types";
import { bare } from "@/domain/terraform/address";
import type { Action, Resource } from "@/domain/terraform/types";
import type { Picture } from "./build";

/** From this many cards on, a drawing fitted to the screen can no longer be read. */
export const CROWDED = 30;

export interface Folded extends Picture {
  /** What each folded card stands for. */
  folds: Map<string, string[]>;
  /** The folded card that a resource is in. */
  inside: Map<string, string>;
}

const STACK = 3;
const quiet = (a: Action | undefined) => !a || a === "none" || a === "read";

/** One card for what stays the same together, and for copies of one resource that change alike. Every change stays in sight. */
export function foldPicture({ diagram, actions, hidden }: Picture, resources: Resource[], opened: ReadonlySet<string>): Folded {
  const byAddress = new Map(resources.map((r) => [r.address, r]));
  const frames = new Map(diagram.groups.map((g) => [g.id, g]));
  const holders = (id?: string): string[] => (id && frames.has(id) ? [id, ...holders(frames.get(id)!.parent)] : []);
  const cards = new Map<string, DiagramNode>();
  const folds = new Map<string, string[]>();
  const inside = new Map<string, string>();
  const fold = (card: DiagramNode, members: string[]) => {
    cards.set(card.id, card);
    folds.set(card.id, members);
    for (const m of members) inside.set(m, card.id);
  };

  // Frames in which nothing changes. Where nothing changes at all, only the innermost: one card for everything says nothing.
  const contents = new Map<string, string[]>(diagram.groups.map((g) => [g.id, []]));
  for (const n of [...diagram.nodes, ...diagram.groups]) for (const id of holders(n.parent)) contents.get(id)!.push(n.id);
  const calm = [...actions.values()].every(quiet);
  const foldable = new Set(
    diagram.groups
      .filter((g) => {
        const all = contents.get(g.id)!;
        return !opened.has(`fold:frame:${g.id}`) && all.length > 1 && [g.id, ...all].every((id) => quiet(actions.get(id))) && !(calm && all.some((id) => frames.has(id)));
      })
      .map((g) => g.id),
  );
  for (const g of diagram.groups) {
    if (!foldable.has(g.id) || holders(g.parent).some((id) => foldable.has(id))) continue;
    const members = [g.id, ...contents.get(g.id)!];
    const count = members.filter((id) => byAddress.has(id)).length;
    fold({ id: `fold:frame:${g.id}`, label: g.label, note: `${count} resources`, icon: g.icon ?? "module", parent: g.parent }, members);
  }

  const gather = (keyOf: (n: DiagramNode) => string | undefined, least: number, card: (first: DiagramNode, all: DiagramNode[]) => Omit<DiagramNode, "id" | "parent">) => {
    const sets = new Map<string, DiagramNode[]>();
    for (const n of diagram.nodes) {
      const key = inside.has(n.id) ? undefined : keyOf(n);
      if (key && !opened.has(key)) sets.set(key, [...(sets.get(key) ?? []), n]);
    }
    for (const [id, all] of sets) if (all.length >= least) fold({ id, parent: all[0].parent, ...card(all[0], all) }, all.map((n) => n.id));
  };

  gather(
    (n) => (byAddress.get(n.id)?.key === undefined ? undefined : `fold:copies:${n.parent ?? ""}|${bare(n.id)}|${actions.get(n.id)}`),
    STACK,
    (n, all) => ({ label: `${byAddress.get(n.id)!.name} ×${all.length}`, note: n.note, icon: n.icon }),
  );

  // The rest of a module, except what a change touches.
  const touched = new Set(diagram.edges.flatMap((e) => (quiet(actions.get(e.from)) && quiet(actions.get(e.to)) ? [] : [e.from, e.to])));
  gather(
    (n) => {
      const path = byAddress.get(n.id)?.module;
      if (!path || touched.has(n.id) || !quiet(actions.get(n.id)) || holders(n.parent).some((id) => opened.has(`fold:frame:${id}`))) return undefined;
      return `fold:module:${n.parent ?? ""}|${path}`;
    },
    2,
    (n, all) => ({ label: byAddress.get(n.id)!.module!.replace(/^module\./, ""), note: `${all.length} ${diagram.nodes.some((x) => !inside.has(x.id) && !all.includes(x) && byAddress.get(x.id)?.module === byAddress.get(n.id)!.module) ? "more " : ""}resources`, icon: "module" }),
  );

  const at = (id: string) => inside.get(id) ?? id;
  const edges = new Map<string, Diagram["edges"][number]>();
  for (const e of diagram.edges) {
    const [from, to] = [at(e.from), at(e.to)];
    const key = `${from}|${to}`;
    if (from !== to && (!edges.has(key) || (edges.get(key)!.dashed && !e.dashed))) edges.set(key, { ...e, from, to });
  }
  const shown = new Map([...actions].filter(([id]) => !inside.has(id)));
  for (const [id, members] of folds) shown.set(id, actions.get(members.find((m) => actions.has(m))!) ?? "none");
  return {
    diagram: { nodes: [...diagram.nodes.filter((n) => !inside.has(n.id)), ...cards.values()], groups: diagram.groups.filter((g) => !inside.has(g.id)), edges: [...edges.values()] },
    actions: shown,
    hidden,
    folds,
    inside,
  };
}
