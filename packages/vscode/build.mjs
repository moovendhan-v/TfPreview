/** Builds dist/ from the sources of the website: the extension, and its panel. */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import postcss from "postcss";

const here = import.meta.dirname;
const root = path.join(here, "../..");
const dist = path.join(here, "dist");
await rm(dist, { recursive: true, force: true });
await mkdir(dist);

const shared = { bundle: true, minify: true, legalComments: "none", logLevel: "warning", alias: { "@": path.join(root, "src") }, define: { "process.env.NODE_ENV": '"production"' }, logOverride: { "unsupported-directive": "silent" } };
const styles = async () => {
  const from = path.join(here, "src/panel.css");
  // Only the sources: whatever else lies in the repository would change the result, and so cause a release.
  const { css } = await postcss([tailwind({ base: path.join(root, "src"), optimize: { minify: true } })]).process(await readFile(from, "utf8"), { from });
  await writeFile(path.join(dist, "panel.css"), css);
};
await Promise.all([
  build({ ...shared, entryPoints: [path.join(here, "src/extension.ts")], outfile: path.join(dist, "extension.js"), platform: "node", target: "node20", format: "cjs", external: ["vscode"] }),
  build({ ...shared, entryPoints: [path.join(root, "src/features/vscode/main.tsx")], outfile: path.join(dist, "panel.js"), platform: "browser", target: "chrome120", format: "iife", jsx: "automatic" }),
  styles(),
]);
