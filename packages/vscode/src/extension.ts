import path from "node:path";
import * as vscode from "vscode";
import { linkTo } from "@/domain/share/codec";
import { readTerraform } from "@/domain/terraform/read";
import { goToCode, terraformFolders } from "./code";
import { Panels } from "./panels";
import { Cancelled, Failed, isSavedPlan, log, plan, savedPlan, state } from "./terraform";

const APP = "https://tfpreview.cybertechmind.com";

/** Shows what goes wrong, and that something is going on. */
async function working(title: string, job: (token: vscode.CancellationToken) => Promise<void>) {
  try {
    await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title, cancellable: true }, (_, token) => job(token));
  } catch (e) {
    if (e instanceof Cancelled) return;
    const failed = e instanceof Failed;
    // Not waited for, or the command would never end while the message is open.
    void vscode.window.showErrorMessage((e as Error).message, ...(failed ? ["Show Output"] : [])).then((choice) => choice && log.show());
  }
}

/** Terraform runs programs that a configuration names, so only in folders the user trusts. */
function trusted(): boolean {
  if (vscode.workspace.isTrusted) return true;
  void vscode.window.showWarningMessage("Terraform is only run in folders you trust.", "Manage Trust").then((choice) => choice && vscode.commands.executeCommand("workbench.trust.manage"));
  return false;
}

/** The folder to run Terraform in: the one given, that of the open file, or one the user picks. */
async function folderFor(uri: unknown): Promise<string | undefined> {
  const given = uri instanceof vscode.Uri ? uri : vscode.window.activeTextEditor?.document.uri;
  if (given?.scheme === "file") {
    const isFolder = uri instanceof vscode.Uri && ((await vscode.workspace.fs.stat(given)).type & vscode.FileType.Directory) !== 0;
    if (isFolder) return given.fsPath;
    if (/\.(tf|tofu|tfvars)$/.test(given.path)) return path.dirname(given.fsPath);
  }
  const folders = await terraformFolders();
  if (!folders.length) return void vscode.window.showInformationMessage("There are no Terraform files here.");
  if (folders.length === 1) return folders[0];
  const pick = await vscode.window.showQuickPick(folders.map((f) => ({ label: vscode.workspace.asRelativePath(f), folder: f })), { placeHolder: "Which folder should Terraform run in?" });
  return pick?.folder;
}

export function activate(context: vscode.ExtensionContext) {
  const panels = new Panels(context.extensionUri);

  const inFolder = (kind: "plan" | "state") => async (uri?: unknown) => {
    if (!trusted()) return;
    const folder = await folderFor(uri);
    if (!folder) return;
    const name = path.basename(folder);
    await working(kind === "plan" ? `Planning ${name}` : `Reading the state of ${name}`, async (token) => {
      // The plan is of what is on disk.
      if (kind === "plan") await Promise.all(vscode.workspace.textDocuments.filter((d) => d.isDirty && path.dirname(d.uri.fsPath) === folder && /\.(tf|tofu|tfvars)$/.test(d.uri.path)).map((d) => d.save()));
      const source = await (kind === "plan" ? plan : state)(folder, token);
      panels.show(`${kind}:${folder}`, { name: `${name} (${kind})`, snapshot: readTerraform(source) }, vscode.Uri.file(folder), (address) => goToCode(address, async () => [folder]));
    });
  };

  const openFile = async (given?: unknown) => {
    const uri = given instanceof vscode.Uri ? given : (vscode.window.activeTextEditor?.document.uri ?? (await vscode.window.showOpenDialog({ title: "Open a Terraform plan or state" }))?.[0]);
    if (!uri) return;
    const name = path.posix.basename(uri.path);
    await working(`Opening ${name}`, async (token) => {
      const saved = await isSavedPlan(uri);
      if (saved && !trusted()) return;
      const source = saved ? await savedPlan(uri.fsPath, token) : new TextDecoder().decode(await vscode.workspace.fs.readFile(uri));
      panels.show(uri.toString(), { name, snapshot: readTerraform(source) }, vscode.Uri.joinPath(uri, ".."), (address) =>
        // The file does not say which configuration it is of. Beside it is the best guess, then anywhere.
        goToCode(address, async () => [path.dirname(uri.fsPath)], terraformFolders),
      );
    });
  };

  const copyLink = async () => {
    const shared = panels.active?.shared;
    if (!shared) return;
    const { url, without } = await linkTo(APP, shared);
    await vscode.env.clipboard.writeText(url);
    void vscode.window.showInformationMessage(`Link copied. It holds the ${shared.snapshot.kind} itself, so share it only with people who may see it.${without.length ? ` Left out, to fit: ${without.join(", ")}.` : ""}`);
  };

  context.subscriptions.push(
    panels,
    log,
    vscode.commands.registerCommand("tfpreview.plan", inFolder("plan")),
    vscode.commands.registerCommand("tfpreview.state", inFolder("state")),
    vscode.commands.registerCommand("tfpreview.open", openFile),
    vscode.commands.registerCommand("tfpreview.copyLink", copyLink),
  );
  // For the tests, which cannot click in a panel.
  return { onMessage: panels.onMessage, goTo: (address: string) => panels.active?.goTo(address), inFront: () => panels.active?.shared.name };
}
