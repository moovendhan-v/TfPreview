import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { basename, relative } from "node:path";
import { parseArgs } from "node:util";
import { linkTo } from "@/domain/share/codec";
import { planComment, planSummary } from "@/domain/share/comment";
import { dataAtRisk } from "@/domain/terraform/risk";
import { readTerraform } from "@/domain/terraform/read";
import type { Snapshot } from "@/domain/terraform/types";
import { comment, pullRequest } from "./github";
import { version } from "./package.json";

/** Where the app runs, unless --url or TFPREVIEW_URL says otherwise. */
const APP = "https://tfpreview.cybertechmind.com";

const HELP = `Open a Terraform plan or state as an architecture diagram.

Usage
  tfpreview tfplan                       a plan saved with terraform plan -out=tfplan
  tfpreview plan.json                    a JSON plan or state, or a .tfstate file
  tfpreview                              the current state of this directory
  terraform show -json | tfpreview       anything Terraform prints

Options
  -p, --print      print the link and do not open the browser
  -u, --url <url>  address of the app (or set TFPREVIEW_URL; now ${process.env.TFPREVIEW_URL || APP})
  -c, --comment    in GitHub Actions: comment on the pull request, without any values
  -n, --name <name>  with --comment: which plan this is (default: the directory)
  -l, --link       with --comment: also add the link, which holds the values too
  -v, --version    show the version
  -h, --help       show this

The link holds the plan itself, after the #, which browsers do not send to the server.
Values marked as sensitive are masked first. Still, share it only with people who may see the plan.
`;

/** Notes go to stderr, so that --print gives nothing but the link. */
const say = (text: string) => process.stderr.write(`${text}\n`);

function terraform(...args: string[]): string {
  for (const command of ["terraform", "tofu"]) {
    try {
      const out = execFileSync(command, args, { encoding: "utf8", maxBuffer: 1024 ** 3, stdio: ["ignore", "pipe", "inherit"] });
      // The wrapper that setup-terraform installs can print lines of its own around the JSON.
      return out.split("\n").find((line) => line.startsWith("{")) ?? out;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw new Error(`${command} ${args.join(" ")} failed.`);
    }
  }
  throw new Error("Neither terraform nor tofu was found.");
}

/** Saved plans are zip files, which only Terraform itself can read. */
function isSavedPlan(path: string): boolean {
  const start = Buffer.alloc(2);
  const file = openSync(path, "r");
  readSync(file, start, 0, 2, 0);
  closeSync(file);
  return start.toString() === "PK";
}

function read(path: string | undefined): { name: string; source: string } {
  if (path && path !== "-") {
    if (!existsSync(path) || !statSync(path).isFile()) throw new Error(`There is no file ${path}.`);
    return { name: basename(path), source: isSavedPlan(path) ? terraform("show", "-json", path) : readFileSync(path, "utf8") };
  }
  const input = process.stdin.isTTY || path === undefined && !piped() ? "" : readFileSync(0, "utf8");
  if (input.trim()) return { name: "terraform", source: input };
  if (path === "-") throw new Error("Nothing came in through the pipe.");
  return { name: "terraform.tfstate", source: terraform("show", "-json") };
}

/** In a script, stdin can be neither a terminal nor a pipe with anything in it. */
function piped(): boolean {
  const stat = statSync("/dev/stdin", { throwIfNoEntry: false });
  return process.platform === "win32" || !stat || stat.isFIFO() || stat.isFile() || stat.isSocket();
}

function summary(s: Snapshot): string {
  const count = s.resources.filter((r) => r.mode === "managed").length;
  const risks = dataAtRisk(s).map((r) => r.resource.address);
  const warning = risks.length ? `\nData may be lost, in ${risks.slice(0, 5).join(", ")}${risks.length > 5 ? ` and ${risks.length - 5} more` : ""}` : "";
  return s.kind === "state" ? `State with ${count} ${count === 1 ? "resource" : "resources"}` : `Plan: ${planSummary(s)}${warning}`;
}

/** Which plan this is: its directory in the repository, or the repository itself. */
function place(): string {
  const root = process.env.GITHUB_WORKSPACE;
  const path = root ? relative(root, process.cwd()).replaceAll("\\", "/") : "";
  return path && !path.startsWith("..") ? path : (process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "terraform");
}

/**
 * Systems limit how long an argument of a command can be, to 8,000 characters or less on Windows, and links are often
 * longer. So the browser is given a short local address, which answers once and sends it on to the link.
 */
function openBrowser(link: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const path = `/${randomUUID()}`;
    const server = createServer((req, res) => {
      if (req.url !== path) return void res.writeHead(404).end();
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", connection: "close" });
      res.end(`<!doctype html><title>TF Preview</title><script>location.replace(${JSON.stringify(link).replace(/</g, "\\u003c")})</script>`, () => finish());
    });
    const finish = (error?: Error) => {
      clearTimeout(timer);
      server.close();
      server.closeAllConnections();
      if (error) reject(error);
      else resolve();
    };
    const failed = () => finish(new Error("The browser did not open. Get the link with --print."));
    const timer = setTimeout(failed, 30_000);
    server.on("error", finish);
    server.listen(0, "127.0.0.1", () => {
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`;
      const [command, ...args] = process.platform === "darwin" ? ["open", url] : process.platform === "win32" ? ["rundll32", "url.dll,FileProtocolHandler", url] : ["xdg-open", url];
      const child = spawn(command, args, { stdio: "ignore", detached: true });
      child.on("error", failed);
      child.on("exit", (code) => code && failed());
      child.unref();
    });
  });
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { print: { type: "boolean", short: "p" }, url: { type: "string", short: "u" }, version: { type: "boolean", short: "v" }, help: { type: "boolean", short: "h" }, comment: { type: "boolean", short: "c" }, name: { type: "string", short: "n" }, link: { type: "boolean", short: "l" } },
  });
  if (values.help) return void process.stdout.write(HELP);
  if (values.version) return void process.stdout.write(`${version}\n`);
  if (positionals.length > 1) throw new Error("Give one file.");
  const app = values.url ?? (process.env.TFPREVIEW_URL || APP);
  if (!/^https?:\/\//.test(app) || !URL.canParse(app)) throw new Error(`${app} is not an address such as https://example.com.`);

  const { name, source } = read(positionals[0]);
  const snapshot = readTerraform(source);
  if (values.comment) {
    if (snapshot.kind !== "plan") throw new Error("--comment needs a plan, such as tfpreview tfplan --comment.");
    const { number, commit } = pullRequest();
    const plan = values.name || place();
    const link = values.link ? await linkTo(app, { name: plan, snapshot }).then((l) => l.url, () => undefined) : undefined;
    say(summary(snapshot));
    return say(await comment(plan, planComment(snapshot, { name: plan, commit, link }), number));
  }
  const { url, without } = await linkTo(app, { name, snapshot });
  say(summary(snapshot));
  if (without.length) say(`Left out, to fit into a link: ${without.join(", ")}.`);
  if (values.print) return void process.stdout.write(`${url}\n`);
  await openBrowser(url);
  say(`Opened in the browser, at ${new URL(app).origin}`);
}

main().catch((e: Error) => {
  say(`tfpreview: ${e.message}`);
  process.exitCode = 1;
});
