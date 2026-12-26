import type { Resource, Snapshot } from "./types";

/**
 * Types whose content is gone with them, by their whole name: a policy or subnet group of a database holds nothing.
 * Caches and logs are left out, and so is what only runs, or a warning would stand on every other plan.
 */
const HOLDS: [what: string, types: RegExp][] = (
  [
    ["a database", `aws_(db_instance|rds_cluster|rds_global_cluster|dynamodb_table|dynamodb_global_table|docdb_cluster|docdbelastic_cluster|neptune_cluster|redshift_cluster|redshiftserverless_namespace|opensearch_domain|opensearchserverless_collection|elasticsearch_domain|memorydb_cluster|keyspaces_table|keyspaces_keyspace|timestreamwrite_(database|table)|dsql_cluster)
      |google_(sql_database_instance|sql_database|spanner_instance|spanner_database|alloydb_cluster|bigquery_dataset|bigquery_table|bigtable_instance|bigtable_table|firestore_database)
      |azurerm_(mssql_server|mssql_database|mssql_managed_instance|mssql_managed_database|sql_server|sql_database|(postgresql|mysql)(_flexible)?_server|(postgresql|mysql)(_flexible_server)?_database|mariadb_server|cosmosdb_account|cosmosdb_(sql|mongo|gremlin|cassandra)_(database|container|collection|graph|keyspace|table)|cosmosdb_table|kusto_cluster|kusto_database)
      |mongodbatlas_(cluster|advanced_cluster|flex_cluster|serverless_instance)|digitalocean_database_(cluster|db)|cloudflare_d1_database|snowflake_(database|schema|table)|postgresql_(database|schema)|mysql_database|oci_(database_.*(database|db_system)|mysql_mysql_db_system)|neon_(project|database)|planetscale_database|supabase_project|vultr_database|linode_database_(mysql|postgresql)(_v2)?|scaleway_rdb_(instance|database)|elasticstack_elasticsearch_index|ec_deployment`],
    ["files", `aws_(s3_bucket|s3_directory_bucket|s3tables_table|efs_file_system|fsx_.*_file_system|glacier_vault|backup_vault|ecr_repository)
      |google_(storage_bucket|filestore_instance|artifact_registry_repository)
      |azurerm_(storage_account|storage_container|storage_share|storage_data_lake_gen2_filesystem|netapp_volume|container_registry|recovery_services_vault)
      |digitalocean_spaces_bucket|cloudflare_(r2_bucket|workers_kv_namespace)|minio_s3_bucket|oci_(objectstorage_bucket|file_storage_file_system)|linode_object_storage_bucket|scaleway_object_bucket|github_repository|gitlab_project`],
    ["a disk", `aws_ebs_volume|google_compute_(region_)?disk|azurerm_managed_disk|digitalocean_volume|hcloud_volume|linode_volume|vultr_block_storage|oci_core_volume|openstack_blockstorage_volume_v[23]|kubernetes_persistent_volume(_claim)?(_v1)?`],
    ["messages", `aws_(sqs_queue|kinesis_stream|msk_cluster|msk_serverless_cluster)|google_pubsub_subscription|azurerm_(servicebus_queue|eventhub)|confluent_kafka_(cluster|topic)|kafka_topic`],
    ["secrets", `aws_secretsmanager_secret|google_secret_manager_secret|azurerm_key_vault|vault_mount`],
    ["a key, without which what it encrypted cannot be read", `aws_kms_key|google_kms_crypto_key|azurerm_key_vault_key`],
    ["user accounts", `aws_cognito_user_pool|google_identity_platform_tenant`],
  ] as const
).map(([what, types]) => [what, new RegExp(`^(${types.replace(/\s+/g, "")})$`)]);

export interface Risk {
  resource: Resource;
  /** What is in it. */
  holds: string;
  /** What its own settings say about that, in a few words. */
  detail?: string;
}

/** What it was set to before: that is what counts when Terraform destroys it. */
const setTo = (r: Resource, path: string) => r.attributes.find((a) => a.path === path)?.before;

function detail(r: Resource): string | undefined {
  if (["deletion_protection", "deletion_protection_enabled"].some((p) => setTo(r, p) === "true")) return "deletion protection is on, so this will fail";
  if (setTo(r, "skip_final_snapshot") === "true") return "no final snapshot is taken";
  if (setTo(r, "skip_final_snapshot") === "false") return "a final snapshot is taken first";
  if (["force_destroy", "force_delete"].some((p) => setTo(r, p) === "true")) return "set to be destroyed with everything in it";
  if (/^(aws_s3_bucket|google_storage_bucket|aws_ecr_repository)$/.test(r.type)) return "this fails unless it is empty";
  return undefined;
}

export function riskOf(r: Resource): Risk | undefined {
  if (r.mode !== "managed" || (r.action !== "delete" && r.action !== "replace")) return undefined;
  const holds = HOLDS.find(([, types]) => types.test(r.type))?.[0];
  return holds ? { resource: r, holds, detail: detail(r) } : undefined;
}

/** What a plan destroys or replaces although there is data in it. A new one starts empty. */
export const dataAtRisk = (s: Snapshot): Risk[] =>
  s.kind === "plan" ? s.resources.flatMap((r) => riskOf(r) ?? []).sort((a, b) => Number(a.resource.action === "replace") - Number(b.resource.action === "replace")) : [];
