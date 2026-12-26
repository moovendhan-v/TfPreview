import type { AttributeChange } from "./types";

type Json = unknown;
const isObject = (v: Json): v is Record<string, Json> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNested = (v: Json): v is Record<string, Json> | Json[] => typeof v === "object" && v !== null && Object.keys(v).length > 0;

export const SECRET = "(sensitive)";
export const UNKNOWN = "(known after apply)";

/** Names that hold secrets even when the provider or the file does not mark them. */
const SECRET_NAME = /(^|_)(password|passwd|secret|secret_string|secret_key|private_key|private_key_pem|token|access_key|connection_string|client_secret|api_key|auth_token|kube_config_raw|user_data|user_data_base64)$/i;

const lastName = (path: string) => path.replace(/\[[^\]]*\]$/, "").split(".").at(-1) ?? "";

const print = (v: Json): string => (typeof v === "string" ? v : JSON.stringify(v));

/** Follow a path in a tree of `true` marks. `true` anywhere on the way covers all below it. */
const mark = (marks: Json, key: string | number): Json => (marks === true ? true : isObject(marks) || Array.isArray(marks) ? (marks as Record<string | number, Json>)[key] : undefined);

interface Marks {
  beforeSecret?: Json;
  afterSecret?: Json;
  unknown?: Json;
  /** Paths that force replacement, joined as shown. */
  forces?: Set<string>;
}

const join = (path: string, key: string, inArray: boolean) => (inArray ? `${path}[${key}]` : !path ? key : /^[\w-]+$/.test(key) ? `${path}.${key}` : `${path}["${key}"]`);

/** Policies, container definitions and the like are JSON inside a text. */
function parsed(v: Json): Json {
  if (typeof v !== "string" || !/^\s*[[{]/.test(v)) return undefined;
  try {
    const json: Json = JSON.parse(v);
    return isNested(json) ? json : undefined;
  } catch {
    return undefined;
  }
}

/** `{ name: "DB_PASSWORD", value: … }` hides its secret under a harmless name. */
const secretPair = (v: Json) => isObject(v) && typeof v.name === "string" && SECRET_NAME.test(v.name);

const empty = (v: Json) => v === undefined || v === null || v === "" || (typeof v === "object" && v !== null && !Object.keys(v).length);

/** Two values as a flat list of attributes. */
export function compare(before: Json, after: Json, marks: Marks = {}): AttributeChange[] {
  const out: AttributeChange[] = [];
  const walk = (b: Json, a: Json, bs: Json, as: Json, un: Json, path: string) => {
    const secret = bs === true || as === true || SECRET_NAME.test(lastName(path));
    const unknown = un === true;
    if (path && !secret && !unknown) {
      const [bj, aj] = [parsed(b), parsed(a)];
      if ((bj || aj) && (bj || empty(b)) && (aj || empty(a))) return walk(bj, aj, undefined, undefined, undefined, path);
    }
    if (path && (secret || unknown || (!isNested(b) && !isNested(a)))) {
      const had = !empty(b);
      const has = unknown || !empty(a);
      if (!had && !has) return;
      const same = !unknown && JSON.stringify(b) === JSON.stringify(a);
      out.push({
        path,
        kind: same ? "same" : !had ? "add" : !has ? "remove" : "change",
        before: had ? (secret ? SECRET : print(b)) : undefined,
        after: unknown ? UNKNOWN : has ? (secret ? SECRET : print(a)) : undefined,
        ...(marks.forces?.has(path) && { forces: true }),
      });
      return;
    }
    const inArray = Array.isArray(b) || Array.isArray(a);
    const keys = new Set([b, a, un].flatMap((v) => (isObject(v) || Array.isArray(v) ? Object.keys(v) : [])));
    const at = (v: Json, k: string) => (isObject(v) || Array.isArray(v) ? (v as Record<string, Json>)[k] : undefined);
    for (const k of keys) {
      const hide = k === "value" && (secretPair(b) || secretPair(a));
      walk(at(b, k), at(a, k), hide || mark(bs, k), hide || mark(as, k), at(un, k), join(path, k, inArray));
    }
  };
  walk(before, after, marks.beforeSecret, marks.afterSecret, marks.unknown, "");
  // A forced path can name a whole block, whose fields are listed one by one.
  for (const f of marks.forces ?? []) for (const c of out) if (c.kind !== "same" && (c.path.startsWith(`${f}.`) || c.path.startsWith(`${f}[`))) c.forces = true;
  return out;
}

/** Terraform writes paths as arrays: `["ebs_block_device", 0, "size"]`. */
export const pathText = (parts: Json): string => (Array.isArray(parts) ? parts.reduce<string>((path, p) => join(path, String(p), typeof p === "number"), "") : String(parts));

/** On its way to being computed or left to its default: true, but not what a reader looks for. */
export const isMinor = (a: AttributeChange) => a.kind === "same" || (!a.forces && (a.after === UNKNOWN || (a.kind === "remove" && (a.before === "false" || a.before === "0"))));

/** Marks from the `sensitive_attributes` of a raw state file. */
export function marksFromPaths(paths: Json): Json {
  const root: Record<string, Json> = {};
  if (!Array.isArray(paths)) return root;
  for (const steps of paths) {
    if (!Array.isArray(steps) || !steps.length) continue;
    let at = root;
    steps.forEach((s, i) => {
      const key = isObject(s) ? String(isObject(s.value) ? s.value.value : s.value) : String(s);
      if (i === steps.length - 1) at[key] = true;
      else if (at[key] !== true) at = (at[key] = isObject(at[key]) ? at[key] : {}) as Record<string, Json>;
    });
  }
  return root;
}
