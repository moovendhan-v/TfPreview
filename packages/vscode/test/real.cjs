// Runs inside VS Code with the real Terraform, on the project of project.mjs. See run.mjs.
const assert = require("node:assert/strict");
const { readdirSync } = require("node:fs");
const { tmpdir } = require("node:os");
const vscode = require("vscode");
const { until } = require("./until.cjs");

exports.run = async () => {
  const at = (name) => vscode.Uri.joinPath(vscode.workspace.workspaceFolders[0].uri, name);
  const { onMessage, goTo, shown } = await vscode.extensions.getExtension("moovendhan-the-cybertechmind.tfpreview").activate();
  const said = [];
  onMessage((m) => said.push(m));
  const drawn = (name) => until(`the drawing of ${name}`, () => said.some((m) => m.type === "drawn" && m.name === name && m.shapes > 0) && shown()?.name === name);
  const actions = () => Object.fromEntries(shown().snapshot.resources.filter((r) => r.mode === "managed").map((r) => [r.address, r.action]));
  const line = () => { const e = vscode.window.activeTextEditor; return e && `${vscode.workspace.asRelativePath(e.document.uri)}: ${e.document.lineAt(e.selection.active.line).text}`; };

  /** What the plan of the project has to say, however it was made. */
  const check = () => {
    const found = actions();
    const expected = {
      "terraform_data.kept": "none", "terraform_data.changed": "update", "terraform_data.replaced": "replace", "terraform_data.gone": "delete",
      "aws_s3_bucket.logs": "create", "aws_db_instance.main": "create", 'module.jobs["mail"].aws_sqs_queue.jobs': "create", 'module.jobs["v1.2"].aws_sqs_queue.jobs': "create",
      "module.queue.aws_sqs_queue.this[0]": "create",
    };
    assert.deepEqual(Object.fromEntries(Object.keys(expected).map((k) => [k, found[k]])), expected);
    const text = JSON.stringify(shown().snapshot);
    assert.ok(!text.includes("SECRET"), "the password is hidden");
    assert.ok(text.includes("the shop team"), "the argument with a space arrived");
  };

  // Terraform is found and run, and the plan drawn.
  await vscode.commands.executeCommand("tfpreview.plan", at("shop"));
  await drawn("shop (plan)");
  check();

  // From the diagram to the code: here, in an own module, and in one that Terraform downloaded.
  for (const [address, file, start] of [
    ["terraform_data.replaced", /^shop\/main\.tf: /, 'resource "terraform_data" "replaced"'],
    ['module.jobs["v1.2"].aws_sqs_queue.jobs', /^modules\/jobs\/main\.tf: /, 'resource "aws_sqs_queue" "jobs"'],
    ["module.queue.aws_sqs_queue.this[0]", /^shop\/\.terraform\/modules\/queue\/main\.tf: /, 'resource "aws_sqs_queue" "this"'],
  ]) {
    await goTo(address);
    await until(`the code of ${address}`, () => file.test(line() ?? "") && line().includes(start)).catch((e) => assert.fail(`${e.message}, at ${line()}`));
    await vscode.commands.executeCommand("workbench.action.focusFirstEditorGroup");
    await until("the diagram in front", () => shown()?.name === "shop (plan)");
  }

  // A plan that was saved before, which only Terraform can read.
  await vscode.commands.executeCommand("tfpreview.open", at("shop/saved.tfplan"));
  await drawn("saved.tfplan");
  check();

  // What there is now.
  await vscode.commands.executeCommand("tfpreview.state", at("shop"));
  await drawn("shop (state)");
  assert.deepEqual(Object.keys(actions()).sort(), ["terraform_data.changed", "terraform_data.gone", "terraform_data.kept", "terraform_data.replaced"]);

  // Terraform refuses this one, and nothing opens.
  await vscode.commands.executeCommand("tfpreview.plan", at("wrong"));
  assert.equal(vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => t.label.startsWith("Diagram: ")).length, 3);

  // No plan stays behind: they hold secrets.
  assert.deepEqual(readdirSync(tmpdir()).filter((f) => /^tfpreview-(?!test-)/.test(f)), []);
};
