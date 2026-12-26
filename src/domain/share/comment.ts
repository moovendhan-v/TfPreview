import { ACTION } from "@/domain/diagram/actions";
import { buildPicture } from "@/domain/diagram/build";
import { foldPicture } from "@/domain/diagram/fold";
import { toMermaid } from "@/domain/diagram/mermaid";
import { dataAtRisk } from "@/domain/terraform/risk";
import { ACTIONS, type Action, type Resource, type Snapshot } from "@/domain/terraform/types";
import { isMinor } from "@/domain/terraform/values";

/** GitHub refuses comments above 65,536 characters. */
export const COMMENT_MAX = 65_000;
/** More than this cannot be read in the width of a comment. */
const DRAWN = 40;
const LISTED = 200;

const changes = (s: Snapshot, a: Action) => s.resources.filter((r) => r.action === a);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function planSummary(s: Snapshot): string {
  const parts = ACTIONS.filter((a) => a !== "none").map((a) => [a, changes(s, a).length] as const).filter(([, n]) => n);
  return parts.length ? parts.map(([a, n]) => `${n} to ${ACTION[a].label.toLowerCase()}`).join(", ") : "no changes";
}

/** Text of a plan inside Markdown code, in a table or outside. */
const code = (s: string) => `<code>${s.replace(/[&<>"|`@\\*_~[\]\r\n]/g, (c) => `&#${c.charCodeAt(0)};`)}</code>`;

function why(r: Resource): string {
  const names = (list: Resource["attributes"]) => `${list.slice(0, 5).map((a) => code(a.path)).join(", ")}${list.length > 5 ? ` and ${list.length - 5} more` : ""}`;
  const forced = r.attributes.filter((a) => a.forces);
  if (r.action === "replace" && forced.length) return `because of ${names(forced)}`;
  const changed = r.attributes.filter((a) => a.kind !== "same" && !isMinor(a));
  if (r.action === "update" && changed.length) return names(changed);
  return r.reason ?? "";
}

export interface CommentOptions {
  /** Which plan this is, where a pull request has several. */
  name: string;
  commit?: string;
  /** The link holds the plan with its values, which the rest of the comment does not. */
  link?: string;
}

/** What a plan does, as a comment on a pull request. It names resources and arguments, never their values. */
export function planComment(s: Snapshot, { name, commit, link }: CommentOptions): string {
  const summary = planSummary(s);
  const risks = new Map(dataAtRisk(s).map((r) => [r.resource, r]));
  // First where there is data in it.
  const lost = [...risks.keys(), ...[...changes(s, "delete"), ...changes(s, "replace")].filter((r) => !risks.has(r))];
  const data = (r: Resource) => (risks.has(r) ? `**Holds ${risks.get(r)!.holds}**${risks.get(r)!.detail ? `, ${risks.get(r)!.detail}` : ""}. ` : "");
  const changed = ACTIONS.filter((a) => a !== "none" && a !== "read").flatMap((a) => changes(s, a));
  const head = [`### Terraform plan: ${code(name)}`, `**${summary[0].toUpperCase()}${summary.slice(1)}**`];
  if (lost.length) {
    const first = lost.slice(0, 10).map((r) => `> - ${data(r)}${code(r.address)} will be ${r.action === "delete" ? "destroyed" : "replaced"}${why(r) ? `: ${why(r)}` : ""}`);
    head.push([risks.size ? "> [!CAUTION]" : "> [!WARNING]", `> ${risks.size ? "**Data may be lost.** " : ""}${plural(lost.length, "resource")} will be destroyed or replaced.`, ">", ...first, ...(lost.length > 10 ? [`> - and ${lost.length - 10} more`] : [])].join("\n"));
  }
  if (!changed.length && s.outputs.some((o) => o.kind !== "same")) head.push("Only outputs change.");

  let diagram = "";
  if (changed.length) {
    const { diagram: d, actions } = foldPicture(buildPicture(s, { grouping: "network", supporting: false, unchanged: false }), s.resources, new Set());
    if (d.nodes.length > DRAWN) diagram = `The diagram is too large for a comment. Run <code>tfpreview</code> on this plan to see it.`;
    else if (d.nodes.length) diagram = `\`\`\`mermaid\n${toMermaid({ ...d, edges: d.edges.slice(0, 200) }, actions)}\n\`\`\``;
  }
  const row = (r: Resource) => `| ${ACTION[r.action].label} | ${code(r.address)} | ${why(r)} |`;
  const list = (most: number) =>
    changed.length
      ? `<details><summary>${changed.length === 1 ? "The change" : `All ${changed.length} changes`}</summary>\n\n| | Resource | What changes |\n| --- | --- | --- |\n${changed.slice(0, most).map(row).join("\n")}${changed.length > most ? `\n\nAnd ${changed.length - most} more.` : ""}\n\n</details>`
      : "";
  const foot = `<sub>${commit ? `Commit ${commit.slice(0, 7)} · ` : ""}[TF Preview](https://tfpreview.cybertechmind.com)</sub>`;
  const open = link && `[Open the diagram](${link})`;
  const compose = (...parts: (string | undefined)[]) => [...head, ...parts, foot].filter(Boolean).join("\n\n");

  // What matters least goes first, until it fits.
  const tries = [
    compose(diagram, list(LISTED), open),
    compose(diagram, list(LISTED), link && "The plan is too large for a link in a comment."),
    compose(diagram, list(40)),
    compose(list(40)),
  ];
  return tries.find((t) => t.length <= COMMENT_MAX) ?? compose();
}
