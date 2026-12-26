/** A small project for the test with the real Terraform. No cloud account is needed: nothing of AWS is ever applied. */
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/** With a space, which a shell would split. */
export const ARGUMENT = "-var=owner=the shop team";

const before = `
resource "terraform_data" "kept" { input = "a" }
resource "terraform_data" "changed" { input = "a" }
resource "terraform_data" "replaced" { triggers_replace = "a" }
resource "terraform_data" "gone" { input = "a" }
`;

const after = `terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

# Not an account. It is enough for a plan that only creates.
provider "aws" {
  region                      = "eu-west-1"
  access_key                  = "test"
  secret_key                  = "test"
  skip_credentials_validation = true
  skip_metadata_api_check     = true
  skip_requesting_account_id  = true
}

variable "owner" { type = string }

resource "terraform_data" "kept" { input = "a" }
resource "terraform_data" "changed" { input = "b" }
resource "terraform_data" "replaced" { triggers_replace = "b" }

resource "aws_s3_bucket" "logs" {
  bucket = "shop-logs"
  tags   = { owner = var.owner }
}

resource "aws_db_instance" "main" {
  engine              = "postgres"
  instance_class      = "db.t4g.medium"
  allocated_storage   = 20
  username            = "shop"
  password            = "hunter2-SECRET"
  skip_final_snapshot = true
}

module "jobs" {
  source   = "../modules/jobs"
  for_each = toset(["mail", "v1.2"])
  name     = each.key
}


# From the registry. One that does not ask AWS anything while planning.
module "network" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 6.0"
  name    = "from-the-registry"
  cidr    = "10.0.0.0/16"
}
`;

const jobs = `variable "name" { type = string }

resource "aws_sqs_queue" "jobs" {
  name = "jobs-\${replace(var.name, ".", "-")}"
}
`;

/** Makes the project in `folder`, with a state that differs from the code. */
export async function makeProject(folder, { registry = true } = {}) {
  const shop = path.join(folder, "shop");
  const terraform = (...args) => execFileSync("terraform", args, { cwd: shop, stdio: ["ignore", "ignore", "inherit"] });
  await mkdir(shop, { recursive: true });
  await mkdir(path.join(folder, "modules/jobs"), { recursive: true });
  await mkdir(path.join(folder, "wrong"));
  await writeFile(path.join(folder, "wrong/main.tf"), 'resource "terraform_data" "a" { input = var.missing }\n');
  await writeFile(path.join(folder, "modules/jobs/main.tf"), jobs);
  await writeFile(path.join(shop, "main.tf"), before);
  terraform("init", "-input=false");
  terraform("apply", "-input=false", "-auto-approve");
  await writeFile(path.join(shop, "main.tf"), registry ? after : after.slice(0, after.indexOf("\n# From the registry")));
  terraform("init", "-input=false");
  terraform("plan", "-input=false", ARGUMENT, "-out=saved.tfplan");
  return folder;
}
