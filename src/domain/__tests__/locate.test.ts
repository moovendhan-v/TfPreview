import path from "node:path";
import { expect, test } from "vitest";
import { locate, type Files } from "../../../packages/vscode/src/locate";

const tree: Record<string, string> = {
  "/w/shop/main.tf": '# resource "aws_s3_bucket" "logs" {\n/*\nresource "aws_s3_bucket" "logs" {}\n*/\nresource "aws_s3_bucket" "logs_old" {}\nresource "aws_s3_bucket" "logs" {\n}\ndata "aws_ami" "logs" {}\n',
  "/w/shop/modules.tf": 'module "jobs" {\n  for_each = toset(["a.b"])\n  source   = "../modules/jobs"\n}\nmodule "vpc" {\n  source = "terraform-aws-modules/vpc/aws"\n}\n\nmodule "far" {\n  source = "git::https://example.com/x"\n}\n',
  "/w/modules/jobs/queue.tf": 'module "inner" {\n  source = "./inner"\n}\n\n  resource aws_sqs_queue jobs {\n}\n',
  "/w/modules/jobs/inner/a.tofu": '\nresource "aws_iam_role" "r" {}',
  "/w/shop/.terraform/modules/modules.json": '{"Modules":[{"Key":"","Dir":"."},{"Key":"vpc","Dir":".terraform/modules/vpc"}]}',
  "/w/shop/.terraform/modules/vpc/main.tf": 'resource "aws_vpc" "this" {}',
};
const files: Files = {
  list: async (dir) => Object.keys(tree).filter((f) => path.dirname(f) === path.normalize(dir)).map((f) => path.basename(f)),
  read: async (f) => tree[f],
};
const at = async (address: string) => {
  const p = await locate(address, "/w/shop", files);
  return p && `${p.file}:${p.line + 1}${p.module ? ` (module ${p.module})` : ""}`;
};

test("finds the block, not what looks like it", async () => {
  expect(await at("aws_s3_bucket.logs[0]")).toBe("/w/shop/main.tf:6");
  expect(await at("data.aws_ami.logs")).toBe("/w/shop/main.tf:8");
  expect(await at("aws_s3_bucket.gone")).toBeUndefined();
});

test("goes through modules, own and installed", async () => {
  expect(await at('module.jobs["a.b"].aws_sqs_queue.jobs')).toBe("/w/modules/jobs/queue.tf:5");
  expect(await at('module.jobs["module.x"].module.inner.aws_iam_role.r["module.y.z"]')).toBe("/w/modules/jobs/inner/a.tofu:2");
  expect(await at("module.vpc.aws_vpc.this[0]")).toBe("/w/shop/.terraform/modules/vpc/main.tf:1");
});

test("falls back to the call of the module", async () => {
  expect(await at("module.far.aws_vpc.this")).toBe("/w/shop/modules.tf:9 (module far)");
  expect(await at("module.vpc.aws_vpc.gone")).toBe("/w/shop/modules.tf:5 (module vpc)");
  expect(await at("module.gone.aws_vpc.this")).toBeUndefined();
});
