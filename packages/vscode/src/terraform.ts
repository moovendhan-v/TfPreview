import { spawn } from "node:child_process";
import { mkdtemp, open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import * as vscode from "vscode";

export const log = vscode.window.createOutputChannel("TF Preview");

export class Cancelled extends Error {}
/** Terraform itself failed; what it said is in the output. */
export class Failed extends Error {}

const settings = (folder: string) => vscode.workspace.getConfiguration("tfpreview", vscode.Uri.file(folder));

function run(command: string, args: string[], cwd: string, token: vscode.CancellationToken): Promise<string> {
  return new Promise((resolve, reject) => {
    log.appendLine(`\n${cwd}\n> ${command} ${args.join(" ")}`);
    const child = spawn(command, args, { cwd, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, TF_IN_AUTOMATION: "1" } });
    const out: Buffer[] = [];
    // Asked to stop like this, Terraform still releases the lock on the state.
    const stop = token.onCancellationRequested(() => child.kill("SIGINT"));
    // JSON holds secrets, so it never goes to the output.
    const json = args.includes("-json");
    child.stdout.on("data", (d: Buffer) => (json ? out.push(d) : log.append(d.toString())));
    child.stderr.on("data", (d: Buffer) => log.append(d.toString()));
    child.on("error", (e) => {
      stop.dispose();
      reject(e);
    });
    child.on("close", (code) => {
      stop.dispose();
      if (token.isCancellationRequested) reject(new Cancelled());
      else if (code) reject(new Failed(`${command} ${args[0]} failed.`));
      else resolve(Buffer.concat(out).toString("utf8"));
    });
  });
}

async function terraform(args: string[], cwd: string, token: vscode.CancellationToken): Promise<string> {
  const chosen = settings(cwd).get<string>("command")?.trim();
  for (const command of chosen ? [chosen] : ["terraform", "tofu"]) {
    try {
      return await run(command, args, cwd, token);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }
  throw new Error(chosen ? `${chosen} was not found. Check the setting tfpreview.command.` : "Neither terraform nor tofu was found. Install one, or set tfpreview.command.");
}

export async function plan(folder: string, token: vscode.CancellationToken): Promise<string> {
  // A saved plan holds secrets: only this user can read the folder, and it is gone afterwards.
  const dir = await mkdtemp(path.join(tmpdir(), "tfpreview-"));
  const file = path.join(dir, "tfplan");
  try {
    await terraform(["plan", "-input=false", "-no-color", ...(settings(folder).get<string[]>("planArguments") ?? []), `-out=${file}`], folder, token);
    return await terraform(["show", "-json", file], folder, token);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export const state = (folder: string, token: vscode.CancellationToken) => terraform(["show", "-json"], folder, token);
export const savedPlan = (file: string, token: vscode.CancellationToken) => terraform(["show", "-json", file], path.dirname(file), token);

/** Saved plans are zip files, which only Terraform itself can read. */
export async function isSavedPlan(uri: vscode.Uri): Promise<boolean> {
  if (uri.scheme !== "file") return false;
  const file = await open(uri.fsPath, "r");
  try {
    const { buffer } = await file.read(Buffer.alloc(2), 0, 2, 0);
    return buffer.toString() === "PK";
  } finally {
    await file.close();
  }
}
