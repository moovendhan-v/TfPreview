import { ACTION } from "@/domain/diagram/actions";
import type { Diagram } from "@/domain/diagram/types";
import { typeName } from "@/domain/terraform/catalog";
import type { Action } from "@/domain/terraform/types";

/** Names come from a plan, so nothing in them may end the label or count as Mermaid or HTML. */
const safe = (s: string) => s.replace(/[^\p{L}\p{N} _.:/·×-]/gu, (c) => `#${c.codePointAt(0)};`);
/** As many unconnected ones beside each other as fit the width of a comment. */
const ACROSS = 4;
const SIGN: Record<Action, string> = { create: "+", update: "~", replace: "-/+", delete: "-", read: "", none: "" };

/** The drawing as Mermaid, which GitHub and GitLab show in comments. */
export function toMermaid(d: Diagram, actions: Map<string, Action>): string {
  const ids = new Map([...d.groups, ...d.nodes].map((n, i) => [n.id, `n${i}`]));
  const lines = ["flowchart LR"];
  const mark = (id: string) => (actions.has(id) ? `:::${actions.get(id) === "delete" ? "destroy" : actions.get(id)}` : "");
  const connected = new Set(d.edges.flatMap((e) => [e.from, e.to]));
  const inside = (parent: string | undefined, indent: string) => {
    const nodes = d.nodes.filter((x) => x.parent === parent);
    for (const n of nodes) {
      const action = actions.get(n.id) ?? "none";
      const does = action === "none" || action === "read" ? "" : `<br/>${safe(SIGN[action])} ${ACTION[action].label.toLowerCase()}`;
      lines.push(`${indent}${ids.get(n.id)}["<b>${safe(n.label)}</b><br/>${safe(typeName(n.icon ?? ""))}${does}"]${mark(n.id)}`);
    }
    // Mermaid would put them all below each other. These links are not drawn.
    const alone = nodes.filter((n) => !connected.has(n.id)).map((n) => ids.get(n.id));
    for (let i = 0; i < alone.length; i += ACROSS) if (alone[i + 1]) lines.push(`${indent}${alone.slice(i, i + ACROSS).join(" ~~~ ")}`);
    for (const g of d.groups.filter((x) => x.parent === parent)) {
      lines.push(`${indent}subgraph ${ids.get(g.id)}["${safe(g.label)}"]`, `${indent}  direction LR`);
      inside(g.id, `${indent}  `);
      lines.push(`${indent}end`);
      const action = actions.get(g.id);
      const changed = action && action !== "none" && action !== "read";
      lines.push(`${indent}style ${ids.get(g.id)} fill:#f6f4fc,color:#1b1c26,stroke:${changed ? `${ACTION[action].light[0]},stroke-width:2px` : "#d3cdea"}`);
    }
  };
  inside(undefined, "  ");
  for (const e of d.edges) lines.push(`  ${ids.get(e.from)} ${e.dashed ? "-.->" : "-->"} ${ids.get(e.to)}`);
  for (const action of new Set(d.nodes.map((n) => actions.get(n.id) ?? "none"))) {
    const [ink, wash] = ACTION[action].light;
    lines.push(`  classDef ${action === "delete" ? "destroy" : action} fill:${wash},stroke:${ink},color:${ink}`);
  }
  return lines.join("\n");
}
