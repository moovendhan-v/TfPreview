import type { Reference } from "./types";

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

interface Module {
  path: string;
  config: Json;
  /** Arguments of the call, and the module that makes it. */
  call?: { args: Json; from: Module };
}

/** Every `references` list below an expression. */
function mentioned(expression: unknown): string[] {
  if (Array.isArray(expression)) return expression.flatMap(mentioned);
  if (typeof expression !== "object" || expression === null) return [];
  return Object.entries(expression).flatMap(([k, v]) => (k === "references" && Array.isArray(v) ? v.filter((x) => typeof x === "string") : k === "constant_value" ? [] : mentioned(v)));
}

/** Which resource refers to which, by address without indexes. Follows variables into modules and outputs out of them. */
export function readReferences(configuration: unknown): Map<string, Reference[]> {
  const out = new Map<string, Reference[]>();
  const modules = new Map<string, Module>();
  const collect = (m: Module) => {
    modules.set(m.path, m);
    for (const [name, call] of Object.entries(obj(m.config.module_calls))) {
      collect({ path: `${m.path}module.${name}.`, config: obj(obj(call).module), call: { args: obj(obj(call).expressions), from: m } });
    }
  };
  collect({ path: "", config: obj(obj(configuration).root_module) });

  const resolve = (ref: string, m: Module, seen: Set<string>): string[] => {
    const id = `${m.path}|${ref}`;
    if (seen.has(id)) return [];
    seen.add(id);
    const [first, second, third] = ref.split(".").map((p) => p.replace(/\[.*$/, ""));
    if (first === "var") return m.call ? mentioned(m.call.args[second]).flatMap((r) => resolve(r, m.call!.from, seen)) : [];
    if (first === "module") {
      const inner = modules.get(`${m.path}module.${second}.`);
      // The list also names the module itself, which would connect to everything in it.
      if (!inner || !third) return [];
      return mentioned(obj(obj(inner.config.outputs)[third]).expression).flatMap((r) => resolve(r, inner, seen));
    }
    // The file does not say what a local value is made of.
    if (["local", "each", "count", "path", "terraform", "self"].includes(first)) return [];
    if (first === "data") return third ? [`${m.path}data.${second}.${third}`] : [];
    return second ? [`${m.path}${first}.${second}`] : [];
  };

  for (const m of modules.values()) {
    for (const r of arr(m.config.resources).map(obj)) {
      const from = m.path + String(r.address);
      const refs = new Map<string, Reference>();
      const add = (names: string[], via?: string) => {
        for (const to of names.flatMap((n) => resolve(n, m, new Set()))) if (to !== from) refs.set(`${to}|${via}`, { to, via });
      };
      for (const [argument, expression] of Object.entries(obj(r.expressions))) add(mentioned(expression), argument);
      add([...mentioned(r.for_each_expression), ...mentioned(r.count_expression)]);
      add(arr(r.depends_on).map(String), "depends_on");
      out.set(from, [...refs.values()]);
    }
  }
  return out;
}
