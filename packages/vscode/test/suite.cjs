// Runs inside VS Code, see run.mjs.
const assert = require("node:assert/strict");
const { existsSync, readFileSync } = require("node:fs");
const vscode = require("vscode");

async function until(what, check, ms = 20_000) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) {
    const found = await check();
    if (found) return found;
  }
  throw new Error(`Waited too long for ${what}`);
}

exports.run = async () => {
  const folder = vscode.workspace.workspaceFolders[0].uri;
  const at = (name) => vscode.Uri.joinPath(folder, name);
  const { onMessage, goTo, inFront } = await vscode.extensions.getExtension("moovendhan-the-cybertechmind.tfpreview").activate();
  const said = [];
  onMessage((m) => said.push(m));
  const drawn = (name) => until(`the drawing of ${name}`, () => said.some((m) => m.type === "drawn" && m.name === name && m.shapes > 5));
  const tabs = () => vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => t.label.startsWith("Diagram: ")).map((t) => t.label);

  // A JSON plan, without Terraform.
  await vscode.commands.executeCommand("tfpreview.open", at("sample.plan.json"));
  await drawn("sample.plan.json");
  const calls = () => (existsSync(at("calls.txt").fsPath) ? readFileSync(at("calls.txt").fsPath, "utf8").trim().split("\n") : []);
  assert.deepEqual(calls(), []);

  // To the code from a file elsewhere in the workspace, through a module.
  const line = () => { const e = vscode.window.activeTextEditor; return e && `${vscode.workspace.asRelativePath(e.document.uri)}:${e.selection.active.line + 1}`; };
  const jump = async (address, to) => {
    await goTo(address);
    await until(`the cursor at ${to}, not ${line()}`, () => line() === to);
  };
  await jump("module.jobs.aws_sqs_queue.jobs", "modules/jobs/queue.tf:2");
  assert.equal(vscode.window.tabGroups.all.length, 2, "beside the diagram");
  await vscode.commands.executeCommand("tfpreview.open", at("sample.plan.json"));
  await until("the diagram in front", () => inFront() === "sample.plan.json");

  // The link holds the plan.
  await vscode.commands.executeCommand("tfpreview.copyLink");
  assert.match(await vscode.env.clipboard.readText(), /^https:\/\/tfpreview\.cybertechmind\.com\/#[\w-]{500,}$/);

  // A plan of the folder of the open file. What was not saved yet is part of it.
  const document = await vscode.workspace.openTextDocument(at("shop/main.tf"));
  const editor = await vscode.window.showTextDocument(document);
  await editor.edit((e) => e.insert(new vscode.Position(0, 0), "# new\n"));
  await vscode.commands.executeCommand("tfpreview.plan");
  await drawn("shop (plan)");
  assert.equal(document.isDirty, false);
  // The diagram now covers its editor, so not through that.
  const more = new vscode.WorkspaceEdit();
  more.insert(document.uri, new vscode.Position(0, 0), "# not saved\n");
  assert.ok(await vscode.workspace.applyEdit(more));
  assert.ok(document.isDirty);
  await until("the plan in front", () => inFront() === "shop (plan)");
  await jump("aws_db_instance.main", "shop/main.tf:3");
  await document.save();
  const [plan, show] = calls();
  assert.ok(plan.includes("/shop plan -input=false -no-color -var=a=b c -out="), plan);
  assert.match(show, /\/shop show -json .*tfplan$/);
  assert.equal(existsSync(show.split(" show -json ")[1]), false, "the plan is deleted");

  // Again: the same panel.
  await vscode.commands.executeCommand("tfpreview.plan", at("shop"));
  assert.deepEqual(tabs().toSorted(), ["Diagram: sample.plan.json", "Diagram: shop (plan)"]);

  // A saved plan is read by Terraform, and what cannot be read opens nothing.
  await vscode.commands.executeCommand("tfpreview.open", at("saved.tfplan"));
  await drawn("saved.tfplan");
  await vscode.commands.executeCommand("tfpreview.open", at("broken.plan.json"));
  assert.equal(tabs().length, 3);
};
