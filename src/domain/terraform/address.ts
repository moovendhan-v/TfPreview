export interface Address {
  module?: string;
  mode: "managed" | "data";
  type: string;
  name: string;
  key?: string;
}

/** Split at dots that are not inside an index such as `["a.b"]`. */
function split(address: string): string[] {
  const parts: string[] = [];
  let part = "";
  let quoted = false;
  let depth = 0;
  for (let i = 0; i < address.length; i++) {
    const c = address[i];
    if (quoted && c === "\\") part += c + address[++i];
    else {
      if (c === '"') quoted = !quoted;
      else if (!quoted && c === "[") depth++;
      else if (!quoted && c === "]") depth--;
      if (c === "." && !quoted && !depth) {
        parts.push(part);
        part = "";
      } else part += c;
    }
  }
  return [...parts, part];
}

export function parseAddress(address: string): Address | null {
  const parts = split(address);
  const modules: string[] = [];
  while (parts[0] === "module" && parts.length > 2) modules.push(parts.splice(0, 2).join("."));
  const mode = parts[0] === "data" ? "data" : "managed";
  if (mode === "data") parts.shift();
  if (parts.length !== 2) return null;
  const [, name, key] = /^([^[]+)(?:\[(.*)\])?$/.exec(parts[1]) ?? [];
  if (!name || !/^[\w-]+$/.test(parts[0])) return null;
  return { module: modules.join(".") || undefined, mode, type: parts[0], name, key: key?.replace(/^"|"$/g, "") };
}

/** Without any index, as written in the configuration. */
export const bare = (address: string) => split(address).map((p) => p.replace(/\[.*\]$/, "")).join(".");
