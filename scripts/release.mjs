#!/usr/bin/env node
/**
 * Decides whether a package needs a release: packs it and compares the result with what is published.
 * Used by .github/workflows/publish.yml and publish-vscode.yml on every push to main.
 *
 *   node scripts/release.mjs cli|vscode
 *
 * Changed: sets the next version in its package.json (the published one plus a patch, or the one in the
 * repository when that is higher) and outputs it as `version`. Nothing is published or committed here.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const target = process.argv[2];
if (target !== "cli" && target !== "vscode") throw new Error("Usage: node scripts/release.mjs cli|vscode");
const vscode = target === "vscode";
const dir = fileURLToPath(new URL(`../packages/${target}`, import.meta.url));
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
  if (vscode) execFileSync("unzip", ["-q", archive, "extension/*", "-d", to]);
  else execFileSync("tar", ["-xzf", archive, "-C", to]);
  const files = readdirSync(to, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
  return new Map(
    files.map((f) => {
      let text = readFileSync(join(f.parentPath, f.name), "utf8").replaceAll("\r\n", "\n");
      if (f.name === "package.json") text = JSON.stringify({ ...JSON.parse(text), version: undefined });
      // vsce changes the case of some names.
      return [join(f.parentPath, f.name).slice(to.length).toLowerCase(), createHash("sha256").update(text).digest("hex")];
    }),
  );
}

async function onNpm() {
  const res = await fetch(`${registry}/${pkg.name}`, { headers: { "cache-control": "no-cache" } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`npm answered ${res.status}`);
  const info = await res.json();
  const version = info["dist-tags"].latest;
  return { version, url: info.versions[version].dist.tarball };
}

async function inMarketplace() {
  const res = await fetch(`${process.env.MARKETPLACE ?? "https://marketplace.visualstudio.com"}/_apis/public/gallery/extensionquery`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json;api-version=3.0-preview.1" },
    // By its full name (7), with versions and files (1 and 2).
    body: JSON.stringify({ filters: [{ criteria: [{ filterType: 7, value: `${pkg.publisher}.${pkg.name}` }] }], flags: 1 | 2 }),
  });
  if (!res.ok) throw new Error(`The Marketplace answered ${res.status}`);
  const latest = (await res.json()).results[0].extensions[0]?.versions[0];
  return latest ? { version: latest.version, url: latest.files.find((f) => f.assetType.endsWith("VSIXPackage")).source } : null;
}

/**
 * npm and the Marketplace can take minutes to list what they have accepted. The GitHub release is there at once,
 * so it is asked too. Without that, two pushes in a row would get the same version, and the second would be lost.
 */
async function onGitHub() {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL = "https://api.github.com" } = process.env;
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY) return null;
  const headers = { authorization: `Bearer ${GITHUB_TOKEN}` };
  const res = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/releases?per_page=100`, { headers });
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  const tag = vscode ? /^vscode-v(\d+\.\d+\.\d+)$/ : /^v(\d+\.\d+\.\d+)$/;
  const all = (await res.json()).filter((r) => !r.draft && tag.test(r.tag_name)).map((r) => ({
    version: tag.exec(r.tag_name)[1],
    url: r.assets.find((a) => a.name.endsWith(vscode ? ".vsix" : ".tgz"))?.url,
    headers: { ...headers, accept: "application/octet-stream" },
  }));
  return all.reduce((a, b) => (a && !newer(b.version, a.version) ? a : b), null);
}

const release = (version, why) => {
  setVersion(version);
  console.log(`::notice::${pkg.name} (${target}) ${why}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);
};

const published = await (vscode ? inMarketplace() : onNpm());
if (!published) {
  if (vscode) release(pkg.version, `${pkg.version}, the first version`);
  // npm lets a workflow publish only a package that exists.
  else console.log(`::warning::${pkg.name} is not on npm yet. Publish it once by hand, as described in docs/publishing.md`);
  process.exit(0);
}
const ours = await onGitHub();
const unlisted = ours && newer(ours.version, published.version);
const live = unlisted ? ours.version : published.version;
// A release without the package leaves only the older one to compare with: at worst a version too many, never one too few.
const source = unlisted && ours.url ? ours : published;
if (unlisted) console.log(`::notice::${pkg.name} ${live} is released, but only ${published.version} is listed yet`);

// Packed with the published version number, so that alone never counts as a change.
setVersion(live);
let changed;
try {
  const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: ["ignore", "ignore", "inherit"] });
  if (vscode) run("npm", ["run", "vscode:package"], join(dir, "../.."));
  else run("npm", ["pack", "--pack-destination", tmp], dir);
  const now = contents(vscode ? join(dir, "tfpreview.vsix") : join(tmp, `${pkg.name}-${live}.tgz`), "new");
  const archive = join(tmp, "published.tgz");
  const tarball = await fetch(source.url, { headers: source.headers });
  if (!tarball.ok) throw new Error(`${source.url} answered ${tarball.status}`);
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
  release(version, `${live} → ${version}${changed.length ? `, changed: ${changed.join(", ")}` : ""}`);
}
