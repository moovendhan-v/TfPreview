import path from "node:path";
import { parseAddress } from "@/domain/terraform/address";

export interface Files {
  /** Names of the files in a folder. None if there is no such folder. */
  list(folder: string): Promise<string[]>;
  read(file: string): Promise<string | undefined>;
}

export interface Place {
  file: string;
  /** Counted from 0. */
  line: number;
  /** The resource itself was not found, only the call of the module that it is in. */
  module?: string;
}

interface Block extends Place {
  body: string;
}

const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The block that starts like this. Comments and text can hold what looks like one, but hardly ever at the start of a line. */
async function find(files: Files, folder: string, ...head: string[]): Promise<Block | undefined> {
  const pattern = new RegExp(`^[ \\t]*${head.map((h, i) => (i ? `"?${literal(h)}"?` : h)).join("[ \\t]+")}[ \\t]*\\{`, "m");
  for (const name of (await files.list(folder)).filter((f) => /\.(tf|tofu)$/.test(f)).sort()) {
    const file = path.join(folder, name);
    const source = (await files.read(file)) ?? "";
    const text = source.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
    const at = pattern.exec(text);
    if (at) return { file, line: text.slice(0, at.index).split("\n").length - 1, body: text.slice(at.index) };
  }
}

/** Where Terraform put each module, written by `terraform init`. */
async function installed(files: Files, root: string): Promise<Map<string, string>> {
  try {
    const { Modules } = JSON.parse((await files.read(path.join(root, ".terraform/modules/modules.json"))) ?? "{}") as { Modules?: { Key: string; Dir: string }[] };
    return new Map(Modules?.map((m) => [m.Key, path.resolve(root, m.Dir)]));
  } catch {
    return new Map();
  }
}

/** Finds a resource of a plan in the configuration in `root`, through the modules that it is in. */
export async function locate(address: string, root: string, files: Files): Promise<Place | undefined> {
  const it = parseAddress(address);
  if (!it) return undefined;
  const modules = [...(it.module ?? "").matchAll(/module\.([\w-]+)(?:\[(?:"(?:[^"\\]|\\.)*"|\d+)\])?/g)].map((m) => m[1]);
  const known = modules.length ? await installed(files, root) : new Map<string, string>();
  let folder = root;
  let call: Place | undefined;
  for (const [i, name] of modules.entries()) {
    const block = await find(files, folder, "module", name);
    if (block) call = { file: block.file, line: block.line, module: modules.slice(0, i + 1).join(".") };
    const source = block && /^[ \t]*source[ \t]*=[ \t]*"([^"]+)"/m.exec(block.body)?.[1];
    // What the code says now goes before what the last init saw.
    const next = source && /^\.\.?\//.test(source) ? path.join(folder, source) : known.get(modules.slice(0, i + 1).join("."));
    if (!next) return call;
    folder = next;
  }
  const block = await find(files, folder, it.mode === "data" ? "data" : "resource", it.type, it.name);
  return block ? { file: block.file, line: block.line } : call;
}
