import path from "node:path";
import * as vscode from "vscode";
import { locate, type Files, type Place } from "./locate";

/** Every folder in the workspace with Terraform files, without what Terraform downloaded. */
export async function terraformFolders(): Promise<string[]> {
  const files = await vscode.workspace.findFiles("**/*.{tf,tofu}", "**/{.terraform,node_modules}/**", 2000);
  return [...new Set(files.filter((f) => f.scheme === "file").map((f) => path.dirname(f.fsPath)))].sort();
}

/** As in the editor, also when it is not saved. */
const files: Files = {
  list: async (folder) => {
    try {
      return (await vscode.workspace.fs.readDirectory(vscode.Uri.file(folder))).map(([name]) => name);
    } catch {
      return [];
    }
  },
  read: async (file) => {
    const open = vscode.workspace.textDocuments.find((d) => d.uri.scheme === "file" && d.uri.fsPath === file);
    if (open) return open.getText();
    try {
      return new TextDecoder().decode(await vscode.workspace.fs.readFile(vscode.Uri.file(file)));
    } catch {
      return undefined;
    }
  },
};

/** Looks in each group of folders until one has it. */
export async function goToCode(address: string, ...groups: (() => Promise<string[]>)[]) {
  let places: Place[] = [];
  for (const folders of groups) {
    const found = (await Promise.all((await folders()).map((f) => locate(address, f, files)))).filter((p) => p !== undefined);
    // The same module can be reached from several folders.
    places = [...new Map(found.map((p) => [`${p.file}:${p.line}`, p])).values()];
    const exact = places.filter((p) => !p.module);
    if (exact.length) places = exact;
    if (places.length) break;
  }
  if (!places.length) return void vscode.window.showInformationMessage(`${address} is not in the code. It may have been removed or renamed.`);
  const place = places.length === 1 ? places[0] : (await vscode.window.showQuickPick(places.map((p) => ({ label: vscode.workspace.asRelativePath(p.file), description: `line ${p.line + 1}`, place: p })), { placeHolder: `${address} is in several places` }))?.place;
  if (!place) return;

  const document = await vscode.workspace.openTextDocument(place.file);
  const range = document.lineAt(Math.min(place.line, document.lineCount - 1)).range;
  const shown = vscode.window.visibleTextEditors.find((e) => e.document === document);
  // Beside the diagram, so that both stay in sight.
  const editor = await vscode.window.showTextDocument(document, { viewColumn: shown?.viewColumn ?? vscode.ViewColumn.Beside, selection: new vscode.Range(range.start, range.start) });
  editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  if (place.module) void vscode.window.showInformationMessage(`This is where module ${place.module} is called. The code of ${address} was not found in it.`);
}
