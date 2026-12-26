import { expect, test } from "vitest";
import { dataAtRisk } from "@/domain/terraform/risk";
import type { Action, Resource, Snapshot } from "@/domain/terraform/types";

const risks = (list: [type: string, action?: Action, before?: Record<string, string>][], kind: "plan" | "state" = "plan") =>
  dataAtRisk({ kind, resources: list.map(([type, action = "delete", before = {}]) => ({ address: `${type}.x`, type, name: "x", mode: "managed", action, refs: [], attributes: Object.entries(before).map(([path, v]) => ({ path, kind: "remove", before: v })) }) as unknown as Resource) } as Snapshot);

test("names what holds data, in every cloud", () => {
  const types = ["aws_db_instance", "aws_s3_bucket", "aws_ebs_volume", "aws_sqs_queue", "aws_kms_key", "google_sql_database_instance", "google_compute_disk", "azurerm_mssql_database", "azurerm_postgresql_flexible_server", "azurerm_storage_account", "mongodbatlas_cluster", "digitalocean_volume", "kubernetes_persistent_volume_claim_v1", "cloudflare_r2_bucket"];
  expect(risks(types.map((t) => [t])).map((r) => r.resource.type)).toEqual(types);
});

test("is silent about everything else", () => {
  expect(risks(["aws_db_subnet_group", "aws_db_parameter_group", "aws_rds_cluster_instance", "aws_s3_bucket_policy", "aws_s3_bucket_versioning", "aws_sqs_queue_policy", "aws_instance", "aws_kms_alias", "azurerm_mssql_firewall_rule", "azurerm_storage_account_network_rules", "aws_elasticache_cluster"].map((t) => [t]))).toEqual([]);
  expect(risks([["aws_db_instance", "update"], ["aws_db_instance", "create"], ["aws_db_instance", "none"]])).toEqual([]);
  expect(risks([["aws_db_instance", "none"]], "state")).toEqual([]);
});

test("puts what is destroyed first, and says what its settings mean", () => {
  const found = risks([["aws_db_instance", "replace", { skip_final_snapshot: "true" }], ["aws_s3_bucket", "delete", { force_destroy: "false" }], ["aws_s3_bucket", "delete", { force_destroy: "true" }], ["aws_rds_cluster", "delete", { deletion_protection: "true", skip_final_snapshot: "true" }], ["aws_dynamodb_table"]]);
  expect(found.map((r) => r.detail)).toEqual(["this fails unless it is empty", "set to be destroyed with everything in it", "deletion protection is on, so this will fail", undefined, "no final snapshot is taken"]);
});
