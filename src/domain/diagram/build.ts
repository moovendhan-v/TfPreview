import type { Diagram } from "@/domain/diagram/types";
import { prefixOf, providerOf } from "@/domain/icons/providers";
import { CONNECTORS, CONTAINERS, FOLDED, KEPT, NOISE, typeName } from "@/domain/terraform/catalog";
import type { Action, Resource, Snapshot } from "@/domain/terraform/types";

export type Grouping = "network" | "module" | "provider";
export interface Options {
  grouping: Grouping;
  supporting: boolean;
  unchanged: boolean;
}

export interface Picture {
  diagram: Diagram;
  actions: Map<string, Action>;
  hidden: { total: number; changed: number };
}

const isContainer = (r: Resource) => CONTAINERS.test(r.type);
export const isSupporting = (r: Resource) => r.mode === "data" || (NOISE.test(r.type) && !KEPT.test(r.type)) || r.type in CONNECTORS || FOLDED.test(r.type);
const isChange = (r: Resource) => r.action !== "none" && r.action !== "read";
const PASS_THROUGH = /_subnet_group$/;

/** The resources worth drawing, what holds them, and how they connect through the ones that are not drawn. */
export function buildPicture(s: Snapshot, o: Options): Picture {
  const byAddress = new Map(s.resources.map((r) => [r.address, r]));
  const targets = (r: Resource, via?: string[]) => [...new Set(r.refs.filter((x) => !via || (x.via && via.includes(x.via))).map((x) => byAddress.get(x.to)!))];
  // Whatever is destroyed or replaced is always drawn: missing that is what goes wrong.
  const drawnAnyway = (r: Resource) => r.mode === "managed" && (r.action === "delete" || r.action === "replace");
  const main = s.resources.filter((r) => !isSupporting(r) || drawnAnyway(r));
  // A plan of nothing but policies and roles is still worth drawing.
  const candidates = main.length && !o.supporting ? main : s.resources;
  const drawn = new Set(candidates);

  /** What a reference stands for once everything that is not drawn is looked through. */
  const expand = (r: Resource, seen = new Set<Resource>()): Resource[] => {
    if (seen.has(r)) return [];
    seen.add(r);
    return drawn.has(r) ? [r] : targets(r).flatMap((x) => expand(x, seen));
  };

  const parents = new Map<Resource, Resource | undefined>();
  const depth = (r: Resource, seen = new Set<Resource>()): number => {
    if (seen.has(r)) return 0;
    seen.add(r);
    return 1 + Math.max(0, ...targets(r).filter(isContainer).map((x) => depth(x, seen)));
  };
  const parentOf = (r: Resource, busy = new Set<Resource>()): Resource | undefined => {
    if (parents.has(r)) return parents.get(r);
    if (busy.has(r)) return undefined;
    busy.add(r);
    const direct = [...new Set(targets(r).flatMap((x) => (!isContainer(x) && (FOLDED.test(x.type) || PASS_THROUGH.test(x.type)) ? targets(x) : [x])))].filter((x) => x !== r && isContainer(x) && drawn.has(x));
    let parent: Resource | undefined;
    if (direct.length) {
      const chain = (c: Resource): Resource[] => {
        const out = [c];
        for (let p = parentOf(c, busy); p && !out.includes(p); p = parentOf(p, busy)) out.push(p);
        return out;
      };
      const deepest = Math.max(...direct.map((c) => depth(c)));
      // Spread over several subnets: place it in what they share.
      parent = direct.filter((c) => depth(c) === deepest).map(chain).reduce((a, b) => a.filter((x) => b.includes(x)))[0];
    }
    busy.delete(r);
    if (parent !== r) parents.set(r, parent);
    return parent;
  };

  // What only runs inside others, such as a task definition, sits where they do.
  for (const r of candidates) {
    if (!FOLDED.test(r.type) || parentOf(r)) continue;
    const user = candidates.find((x) => x.refs.some((y) => y.to === r.address) && parentOf(x));
    if (user) parents.set(r, parentOf(user));
  }

  // Without the unchanged ones, what holds a change still shows where it is.
  let shown = candidates;
  if (!o.unchanged) {
    const keep = new Set(candidates.filter(isChange));
    if (o.grouping === "network") for (const r of [...keep]) for (let p = parentOf(r); p && !keep.has(p); p = parentOf(p)) keep.add(p);
    shown = candidates.filter((r) => keep.has(r));
  }
  // An empty subnet that stays says nothing.
  const occupied = new Set(candidates.map((r) => parentOf(r)));
  const idle = (r: Resource) => !o.supporting && isContainer(r) && !isChange(r) && !occupied.has(r);
  shown = shown.filter((r) => !idle(r));
  const visible = new Set(shown);

  const d: Diagram = { nodes: [], groups: [], edges: [] };
  const parentId = new Map<Resource, string | undefined>();
  if (o.grouping === "network") for (const r of shown) parentId.set(r, parentOf(r)?.address);
  else if (o.grouping === "provider") {
    for (const r of shown) {
      const id = `group:${prefixOf(r.type)}`;
      parentId.set(r, id);
      if (!d.groups.some((g) => g.id === id)) d.groups.push({ id, label: providerOf(r.type).name });
    }
  } else {
    for (const r of shown) {
      parentId.set(r, r.module && `group:${r.module}`);
      // One frame for each module, inside the module that calls it.
      const parts = r.module?.match(/module\.[^.[]+(?:\["(?:[^"\\]|\\.)*"\]|\[\d+\])?/g) ?? [];
      parts.forEach((part, i) => {
        const id = `group:${parts.slice(0, i + 1).join(".")}`;
        if (!d.groups.some((g) => g.id === id)) d.groups.push({ id, label: part, parent: i ? `group:${parts.slice(0, i).join(".")}` : undefined });
      });
    }
  }
  const holders = new Set(parentId.values());
  const label = (r: Resource) => (r.key === undefined ? r.name : `${r.name}[${r.key}]`);
  for (const r of shown) {
    const parent = parentId.get(r);
    if (o.grouping === "network" && holders.has(r.address)) d.groups.push({ id: r.address, label: `${label(r)} · ${typeName(r.type)}`, icon: r.type, parent });
    else d.nodes.push({ id: r.address, label: label(r), note: `${r.mode === "data" ? "data." : ""}${r.type}`, icon: r.type, parent });
  }

  const pairs = new Set<string>();
  const link = (from: Resource, to: Resource, access = false) => {
    if (from === to || !visible.has(from) || !visible.has(to)) return;
    // Naming a network says where something sits, not that it calls it.
    if (isContainer(from) || isContainer(to)) return;
    if (pairs.has(`${from.address}|${to.address}`) || (access && pairs.has(`${to.address}|${from.address}`))) return;
    pairs.add(`${from.address}|${to.address}`);
    d.edges.push({ from: from.address, to: to.address, label: access ? "access" : undefined, dashed: access });
  };

  const serving = (r: Resource): Resource[] => {
    if (!/_target_group$/.test(r.type) || drawn.has(r)) return expand(r);
    const users = s.resources.filter((x) => x.refs.some((y) => y.to === r.address));
    return [
      ...users.filter((x) => /_target_group_attachment$/.test(x.type)).flatMap((x) => targets(x, ["target_id"])),
      ...users.filter((x) => drawn.has(x) && !(x.type in CONNECTORS)),
    ];
  };
  const isPolicy = (r: Resource) => /^aws_iam_(role_policy|role_policy_attachment|policy_attachment|policy)$/.test(r.type);

  // First the ones that say which way requests go. A service also refers to what calls it, which is not a second arrow.
  for (const r of s.resources) {
    const connector = CONNECTORS[r.type];
    if (!connector || drawn.has(r) || /_target_group_attachment$/.test(r.type)) continue;
    const [from, to] = connector.map((names) => targets(r, names.split("|")));
    for (const a of from.flatMap((x) => expand(x))) for (const b of to.flatMap(serving)) link(a, b);
  }
  for (const r of candidates) for (const x of targets(r)) if (!/_target_group$/.test(x.type) || drawn.has(x)) for (const to of expand(x)) if (!pairs.has(`${to.address}|${r.address}`)) link(r, to);
  // Often only IAM says what a function uses: follow its role to the policies.
  if (!o.supporting) {
    const usersOf = new Map<Resource, Resource[]>();
    for (const r of s.resources) for (const x of targets(r)) usersOf.set(x, [...(usersOf.get(x) ?? []), r]);
    for (const role of s.resources.filter((r) => r.type === "aws_iam_role" && !drawn.has(r))) {
      const users = usersOf.get(role) ?? [];
      // A task definition's role belongs to the services that run it.
      const actors = users.flatMap((u) => (drawn.has(u) ? [u] : FOLDED.test(u.type) ? (usersOf.get(u) ?? []).filter((x) => drawn.has(x)) : []));
      const granted = users.filter(isPolicy).flatMap((p) => targets(p).filter((x) => x.type !== "aws_iam_role").flatMap((x) => expand(x)));
      for (const actor of actors) for (const target of granted) link(actor, target, true);
    }
  }

  const left = s.resources.filter((r) => (!drawn.has(r) || idle(r)) && r.mode === "managed");
  return { diagram: d, actions: new Map(shown.map((r) => [r.address, r.action])), hidden: { total: left.length, changed: left.filter(isChange).length } };
}
