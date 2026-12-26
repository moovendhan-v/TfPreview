/**
 * Starts a real VS Code with the built extension and runs a suite in it. On Linux it needs a display: `xvfb-run -a npm run vscode:test`.
 *
 *   node run.mjs         suite.cjs, with a stand-in for Terraform
 *   node run.mjs real    real.cjs, with the terraform on this computer. It downloads the AWS provider, but needs no account
 *
 * EXTENSION: another folder with the extension, such as an unpacked .vsix.
 */
import { chmod, copyFile, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runTests } from "@vscode/test-electron";
import { ARGUMENT, makeProject } from "./project.mjs";

const here = import.meta.dirname;
const real = process.argv[2] === "real";
const folder = await mkdtemp(path.join(tmpdir(), "tfpreview-test-"));

async function standIn() {
  const samples = path.join(here, "../../../public/samples");
  await mkdir(path.join(folder, "shop"));
  await mkdir(path.join(folder, "modules/jobs"), { recursive: true });
  await writeFile(path.join(folder, "shop/main.tf"), 'resource "aws_db_instance" "main" {}\nmodule "jobs" {\n  source = "../modules/jobs"\n}\n');
  await writeFile(path.join(folder, "modules/jobs/queue.tf"), '\nresource "aws_sqs_queue" "jobs" {\n}\n');
  await copyFile(path.join(samples, "sample.plan.json"), path.join(folder, "sample.plan.json"));
  await writeFile(path.join(folder, "broken.plan.json"), '{"a": 1}');
  await writeFile(path.join(folder, "saved.tfplan"), "PK\u0003\u0004");
  // Stands in for Terraform: writes down how it is called, and answers with the sample.
  const terraform = path.join(folder, "terraform.sh");
  await writeFile(terraform, `#!/bin/sh\necho "$PWD $*" >> "${folder}/calls.txt"\nfor a; do case "$a" in -out=*) echo PK > "\${a#-out=}" ;; esac; done\n[ "$1" = show ] && cat "${folder}/sample.plan.json"\nexit 0\n`);
  await chmod(terraform, 0o755);
  return { "tfpreview.command": terraform, "tfpreview.planArguments": ["-var=a=b c"] };
}

/** Without the setting for the command: it has to find Terraform by itself. */
async function withTerraform() {
  await makeProject(folder);
  return { "tfpreview.planArguments": [ARGUMENT] };
}

const settings = await (real ? withTerraform() : standIn());
await mkdir(path.join(folder, ".vscode"));
await writeFile(path.join(folder, ".vscode/settings.json"), JSON.stringify(settings));
// Short, because macOS allows only about a hundred characters for the path of a socket in it.
const user = await mkdtemp(process.platform === "win32" ? path.join(tmpdir(), "tfp-") : "/tmp/tfp-");
await runTests({
  extensionDevelopmentPath: path.resolve(process.env.EXTENSION ?? path.join(here, "..")),
  extensionTestsPath: path.join(here, real ? "real.cjs" : "suite.cjs"),
  cachePath: path.join(here, "../.vscode-test"),
  launchArgs: [folder, "--disable-extensions", "--disable-workspace-trust", `--user-data-dir=${user}`],
});
