/** Starts a real VS Code with the built extension and runs suite.cjs in it. On Linux it needs a display: `xvfb-run -a npm run vscode:test`. */
import { chmod, copyFile, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runTests } from "@vscode/test-electron";

const extension = path.join(import.meta.dirname, "..");
const samples = path.join(extension, "../../public/samples");
const folder = await mkdtemp(path.join(tmpdir(), "tfpreview-test-"));
await mkdir(path.join(folder, ".vscode"));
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
await writeFile(path.join(folder, ".vscode/settings.json"), JSON.stringify({ "tfpreview.command": terraform, "tfpreview.planArguments": ["-var=a=b c"] }));
await runTests({
  extensionDevelopmentPath: extension,
  extensionTestsPath: path.join(extension, "test/suite.cjs"),
  cachePath: path.join(extension, ".vscode-test"),
  launchArgs: [folder, "--disable-extensions", "--disable-workspace-trust"],
});
