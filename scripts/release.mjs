#!/usr/bin/env node
/**
 * Decides whether the command needs a release: packs it and compares the result with what is on npm.
 * Used by .github/workflows/publish.yml on every push to main.
 *
 * Changed: sets the next version in packages/cli/package.json (the published one plus a patch, or the one in the
 * repository when that is higher) and outputs it as `version`. Nothing is published or committed here.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("../packages/cli", import.meta.url));
const manifest = join(dir, "package.json");
const original = readFileSync(manifest, "utf8");
const pkg = JSON.parse(original);
const registry = process.env.NPM_REGISTRY ?? "https://registry.npmjs.org";
const tmp = mkdtempSync(join(tmpdir(), "tfpreview-release-"));
const setVersion = (v) => writeFileSync(manifest, original.replace(/("version":\s*")[^"]+/, `$1${v}`));

const parts = (v) => v.split("-")[0].split(".").map(Number);
const newer = (a, b) => {
  const [x, y] = [parts(a), parts(b)];
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};
const patch = (v) => parts(v).map((n, i) => (i === 2 ? n + 1 : n)).join(".");

/** Path and hash of each file in a packed package, without the version number. */
function contents(archive, name) {
  const to = join(tmp, name);
  mkdirSync(to);
  execFileSync("tar", ["-xzf", archive, "-C", to]);
  const files = readdirSync(to, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  return new Map(
    files.map((f) => {
      let text = readFileSync(join(f.parentPath, f.name), "utf8").replaceAll("\r\n", "\n");
      if (f.name === "package.json") text = JSON.stringify({ ...JSON.parse(text), version: undefined });
      return [join(f.parentPath, f.name).slice(to.length), createHash("sha256").update(text).digest("hex")];
    }),
  );
}

const res = await fetch(`${registry}/${pkg.name}`, { headers: { "cache-control": "no-cache" } });
if (res.status === 404) {
  // npm lets a workflow publish only a package that exists.
  console.log(`::warning::${pkg.name} is not on npm yet. Publish it once by hand, as described in docs/publishing.md`);
  process.exit(0);
}
if (!res.ok) throw new Error(`npm answered ${res.status}`);
const info = await res.json();
const live = info["dist-tags"].latest;

// Packed with the published version number, so that alone never counts as a change.
setVersion(live);
let changed;
try {
  execFileSync("npm", ["pack", "--pack-destination", tmp], { cwd: dir, stdio: ["ignore", "ignore", "inherit"] });
  const now = contents(join(tmp, `${pkg.name}-${live}.tgz`), "new");
  const archive = join(tmp, "published.tgz");
  const tarball = await fetch(info.versions[live].dist.tarball);
  if (!tarball.ok) throw new Error(`npm answered ${tarball.status}`);
  writeFileSync(archive, Buffer.from(await tarball.arrayBuffer()));
  const before = contents(archive, "old");
  changed = [...new Set([...before.keys(), ...now.keys()])].filter((f) => before.get(f) !== now.get(f));
} finally {
  writeFileSync(manifest, original);
}

const raised = newer(pkg.version, live);
if (!changed.length && !raised) {
  console.log(`::notice::${pkg.name} ${live} is up to date`);
} else {
  const version = raised ? pkg.version : patch(live);
  setVersion(version);
  console.log(`::notice::${pkg.name} ${live} → ${version}${changed.length ? `, changed: ${changed.join(", ")}` : ""}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);
}
