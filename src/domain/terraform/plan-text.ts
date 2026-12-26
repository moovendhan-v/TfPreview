import { parseAddress } from "./address";
import type { Action, AttributeChange, OutputChange, Resource, Snapshot } from "./types";
import { SECRET } from "./values";

const HEADERS: [RegExp, Action][] = [
  [/^(.+?) (?:must|will) be replaced|^(.+?) is tainted, so must be replaced|^(.+?) will be replaced, as requested/, "replace"],
  [/^(.+?) will be destroyed/, "delete"],
  [/^(.+?) will be created/, "create"],
  [/^(.+?) will be updated in-place/, "update"],
  [/^(.+?) will be read during apply/, "read"],
  [/^(.+?) will be imported/, "none"],
];

const SECRET_NAME = /(password|secret|token|private_key|access_key|user_data)/i;
const clean = (v: string) => v.trim().replace(/^"(.*)"$/, "$1");

function attribute(line: string, path: string[]): AttributeChange | null {
  const m = /^\s*(\+|-|~|-\/\+|\+\/-)?\s*("[^"]+"|[\w-]+)\s*=\s*(.+)$/.exec(line);
  if (!m) return null;
  const [, sign, name, rest] = m;
  const forces = /# forces replacement/.test(rest);
  const value = rest.replace(/\s*# forces replacement.*$/, "");
  const [left, ...right] = value.split(" -> ");
  const secret = SECRET_NAME.test(name) || value.includes("(sensitive value)");
  const show = (v: string) => (secret ? SECRET : clean(v));
  const base = { path: [...path, clean(name)].join("."), ...(forces && { forces }) };
  if (sign === "+") return { ...base, kind: "add", after: show(value) };
  if (sign === "-") return { ...base, kind: "remove", before: show(left) };
  if (right.length) return { ...base, kind: right.join(" -> ").trim() === "null" ? "remove" : "change", before: show(left), after: right.join(" -> ").trim() === "null" ? undefined : show(right.join(" -> ")) };
  return { ...base, kind: sign ? "change" : "same", before: show(value), after: show(value) };
}

/** What `terraform plan` prints. It names no connections, so they are not known. */
export function readPlanText(source: string): Snapshot | null {
  const lines = source.replace(/\u001b\[[0-9;]*m/g, "").split(/\r?\n/);
  const resources: Resource[] = [];
  const outputs: OutputChange[] = [];
  let current: Resource | null = null;
  let path: string[] = [];
  let heredoc: string | null = null;
  let inOutputs = false;
  for (const line of lines) {
    const comment = /^\s{0,4}# (.+)$/.exec(line)?.[1];
    if (comment) {
      const hit = HEADERS.map(([pattern, action]) => ({ m: pattern.exec(comment), action })).find((h) => h.m);
      const address = hit?.m?.slice(1).find(Boolean);
      const at = address && parseAddress(address);
      if (hit && address && at) {
        current = { address, ...at, action: hit.action, attributes: [], refs: [], tainted: /is tainted/.test(comment) };
        resources.push(current);
        path = [];
        heredoc = null;
        inOutputs = false;
        continue;
      }
      const why = /^\s*# \((.+)\)$/.exec(line)?.[1];
      const from = why && /^moved from (.+)$/.exec(why)?.[1];
      if (current && !current.attributes.length && from) current.movedFrom = from;
      else if (current && !current.attributes.length && why) current.reason = `${why[0].toUpperCase()}${why.slice(1)}.`;
      continue;
    }
    if (/^Changes to Outputs:/.test(line)) {
      current = null;
      inOutputs = true;
      continue;
    }
    if (inOutputs) {
      if (/^\S/.test(line)) inOutputs = false;
      const a = /^ {2}[+~-] /.test(line) ? attribute(line, []) : null;
      if (a) outputs.push({ ...a, sensitive: a.after === SECRET || a.before === SECRET });
      continue;
    }
    if (!current) continue;
    if (heredoc) {
      if (line.trim().replace(/^[+-]\s*/, "") === heredoc) heredoc = null;
      continue;
    }
    if (/^\s*(?:[+~-]|-\/\+|\+\/-)?\s*resource "/.test(line) || /^\s*(?:<=)?\s*data "/.test(line)) continue;
    if (/^ {0,4}\}\s*$/.test(line)) {
      current = null;
      continue;
    }
    const opens = /^\s*(?:[+~-]|-\/\+|\+\/-)?\s*("[^"]+"|[\w-]+)?\s*(?:=\s*)?(?:\w+\()?[{[(]\s*(?:# forces replacement)?$/.exec(line);
    if (opens) {
      path.push(clean(opens[1] ?? "[]"));
      continue;
    }
    if (/^\s*(?:[+~-]\s*)?[}\])]+/.test(line)) {
      path.pop();
      continue;
    }
    const a = attribute(line, path);
    if (!a) continue;
    heredoc = /<<[-~]?(\w+)\s*$/.exec(line)?.[1] ?? null;
    if (heredoc) a.after = a.after === SECRET ? SECRET : "(multi-line text)";
    current.attributes.push(a);
  }
  const nothing = /No changes\.|Your infrastructure matches the configuration/.test(source);
  if (!resources.length && !outputs.length && !nothing) return null;
  return {
    kind: "plan",
    format: "plan-text",
    terraformVersion: undefined,
    resources,
    outputs,
    drift: [],
    warnings: resources.length ? ["The text of a plan does not say how resources are connected. Use terraform show -json to see connections and unchanged resources."] : [],
  };
}
