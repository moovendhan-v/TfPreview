/** Builds dist/ from the sources of the website: the extension, and its panel. */
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import postcss from "postcss";

const here = import.meta.dirname;
const root = path.join(here, "../..");
const dist = path.join(here, "dist");
await rm(dist, { recursive: true, force: true });
await mkdir(dist);

const shared = { bundle: true, metafile: true, minify: true, legalComments: "none", logLevel: "warning", alias: { "@": path.join(root, "src") }, define: { "process.env.NODE_ENV": '"production"' }, logOverride: { "unsupported-directive": "silent" } };
const styles = async () => {
  const from = path.join(here, "src/panel.css");
  // Only the sources: whatever else lies in the repository would change the result, and so cause a release.
  const { css } = await postcss([tailwind({ base: path.join(root, "src"), optimize: { minify: true } })]).process(await readFile(from, "utf8"), { from });
  await writeFile(path.join(dist, "panel.css"), css);
};
const [extension, panel] = await Promise.all([
  build({ ...shared, entryPoints: [path.join(here, "src/extension.ts")], outfile: path.join(dist, "extension.js"), platform: "node", target: "node20", format: "cjs", external: ["vscode"] }),
  build({ ...shared, entryPoints: [path.join(root, "src/features/vscode/main.tsx")], outfile: path.join(dist, "panel.js"), platform: "browser", target: "chrome120", format: "iife", jsx: "automatic" }),
  styles(),
]);

// The licences of the packages that ended up in there, which most of them ask for.
const inputs = [...Object.keys(extension.metafile.inputs), ...Object.keys(panel.metafile.inputs), "node_modules/tailwindcss/"];
const packages = [...new Set(inputs.map((f) => /^.*node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(f)?.[1]).filter(Boolean))].sort();
const notices = await Promise.all(
  packages.map(async (name) => {
    const folder = path.join(root, "node_modules", name);
    const { license, repository } = JSON.parse(await readFile(path.join(folder, "package.json"), "utf8"));
    if (!license) throw new Error(`${name} does not name its licence`);
    const files = (await readdir(folder)).filter((f) => /^(licen[cs]e|notice|copying)/i.test(f)).sort();
    const texts = await Promise.all(files.map(async (f) => (await readFile(path.join(folder, f), "utf8")).replaceAll("\r\n", "\n").trim()));
    const source = String(repository?.url ?? repository ?? `https://www.npmjs.com/package/${name}`);
    return [`${name} (${license})`, source, ...texts].join("\n\n");
  }),
);
await writeFile(path.join(dist, "THIRD-PARTY-NOTICES.txt"), `This extension contains parts of these packages.\n\n${notices.join(`\n\n${"-".repeat(80)}\n\n`)}\n`);
