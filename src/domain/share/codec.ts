import { ACTIONS, type Snapshot } from "@/domain/terraform/types";

/**
 * A plan or state inside a link: JSON, deflated, as base64url after the `#`. Browsers do not send that part to the
 * server. It holds a Snapshot and not the file, so secrets are masked before they can get into a link.
 * Runs in browsers and in Node.
 */
const VERSION = 1;
/** Far above any plan that fits a link; stops a small link from unpacking into gigabytes. */
const MAX_UNPACKED = 200 * 1024 * 1024;

export interface Shared {
  name: string;
  snapshot: Snapshot;
}

const DAMAGED = "This link is damaged or incomplete. Make it again with tfpreview.";

function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const fromBase64Url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export async function encode(shared: Shared): Promise<string> {
  const packed = new Blob([JSON.stringify(shared)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return toBase64Url(new Uint8Array([VERSION, ...new Uint8Array(await new Response(packed).arrayBuffer())]));
}

async function unpack(bytes: Uint8Array): Promise<string> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const decoder = new TextDecoder();
  let [text, size] = ["", 0];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > MAX_UNPACKED) {
      await reader.cancel();
      throw new Error("too large");
    }
    text += decoder.decode(value, { stream: true });
  }
}

type Shape = Record<string, unknown>;
const isShape = (v: unknown): v is Shape => typeof v === "object" && v !== null && !Array.isArray(v);
const texts = (o: Shape, ...keys: string[]) => keys.every((k) => typeof o[k] === "string");
const maybe = (o: Shape, ...keys: string[]) => keys.every((k) => o[k] === undefined || typeof o[k] === "string");
const every = (v: unknown, check: (o: Shape) => boolean) => Array.isArray(v) && v.every((o) => isShape(o) && check(o));
const attribute = (a: Shape) => texts(a, "path") && maybe(a, "before", "after") && ["add", "remove", "change", "same"].includes(a.kind as string);

/** Anyone can make a link, so what is in it is checked before the app relies on it. */
function isSnapshot(v: unknown): v is Snapshot {
  if (!isShape(v) || (v.kind !== "plan" && v.kind !== "state") || !maybe(v, "terraformVersion")) return false;
  const lists = [v.drift, v.warnings].every((l) => Array.isArray(l) && l.every((x) => typeof x === "string"));
  const resource = (r: Shape) =>
    texts(r, "address", "type", "name") &&
    maybe(r, "module", "key", "provider", "reason", "movedFrom") &&
    (r.mode === "managed" || r.mode === "data") &&
    (ACTIONS as readonly unknown[]).includes(r.action) &&
    every(r.attributes, attribute) &&
    every(r.refs, (x) => texts(x, "to") && maybe(x, "via"));
  return lists && every(v.resources, resource) && every(v.outputs, attribute) && (v.prior === undefined || (isShape(v.prior) && v.prior.prior === undefined && isSnapshot(v.prior)));
}

export async function decode(encoded: string): Promise<Shared> {
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(encoded.trim());
  } catch {
    throw new Error(DAMAGED);
  }
  if (bytes[0] !== VERSION) throw new Error(bytes[0] > VERSION && bytes[0] < 16 ? "This link was made by a newer version of tfpreview." : DAMAGED);
  let shared: unknown;
  try {
    shared = JSON.parse(await unpack(bytes.subarray(1)));
  } catch {
    throw new Error(DAMAGED);
  }
  if (!isShape(shared) || typeof shared.name !== "string" || !isSnapshot(shared.snapshot)) throw new Error(DAMAGED);
  return { name: shared.name, snapshot: shared.snapshot };
}

/** Firefox stops at about a million characters, Chrome at two. */
export const LINK_MAX = 1_000_000;

export interface Link {
  url: string;
  /** What had to be left out to make it fit. */
  without: string[];
}

/** The link that opens this in the app at `base`. Leaves out what matters least if it would get too long. */
export async function linkTo(base: string, { name, snapshot }: Shared): Promise<Link> {
  const changed = (s: Snapshot): Snapshot => ({ ...s, prior: undefined, resources: s.resources.map((r) => ({ ...r, attributes: r.attributes.filter((a) => a.kind !== "same") })) });
  const tries: [Snapshot, string[]][] = [
    [snapshot, []],
    [{ ...snapshot, prior: undefined }, ["the state before the plan"]],
    [changed(snapshot), snapshot.kind === "plan" ? ["the state before the plan", "unchanged arguments"] : ["the arguments of each resource"]],
  ];
  for (const [s, without] of tries) {
    const url = new URL(base);
    url.hash = await encode({ name, snapshot: s });
    if (url.href.length <= LINK_MAX) return { url: url.href, without };
  }
  throw new Error("This is too large for a link. Open the app and import the file there.");
}
