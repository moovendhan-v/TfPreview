/** First match wins: resource type pattern to vendor icon. Other providers are in domain/icons/providers.ts. */
export const ICONS: [RegExp, string][] = (
  [
    ["^aws_lambda", "aws-lambda"], ["^aws_(api_gateway|apigatewayv2)", "aws-api-gateway"], ["^aws_appsync", "aws-appsync"],
    ["^aws_s3", "aws-s3"], ["^aws_dynamodb", "aws-dynamodb"], ["^aws_rds_cluster", "aws-aurora"], ["^aws_db_", "aws-rds"],
    ["^aws_elasticache", "aws-elasticache"], ["^aws_sqs", "aws-sqs"], ["^aws_sns", "aws-sns"], ["^aws_ses", "aws-ses"],
    ["^aws_cloudfront", "aws-cloudfront"], ["^aws_route53", "aws-route53"], ["^aws_(lb|alb|elb)($|_)", "aws-elb"],
    ["^aws_ecs", "aws-ecs"], ["^aws_eks", "aws-eks"], ["^aws_ecr", "aws-ecr"], ["^aws_(instance|launch_template|spot)", "aws-ec2"],
    ["^aws_autoscaling", "aws-auto-scaling"], ["^aws_cloudwatch_event", "aws-eventbridge"], ["^aws_scheduler", "aws-eventbridge"],
    ["^aws_cloudwatch", "aws-cloudwatch"], ["^aws_sfn", "aws-step-functions"], ["^aws_kinesis", "aws-kinesis"], ["^aws_msk", "aws-msk"],
    ["^aws_mq", "aws-mq"], ["^aws_opensearch|^aws_elasticsearch", "aws-opensearch"], ["^aws_redshift", "aws-redshift"],
    ["^aws_cognito", "aws-cognito"], ["^aws_secretsmanager", "aws-secrets-manager"], ["^aws_ssm", "aws-systems-manager"],
    ["^aws_kms", "aws-kms"], ["^aws_iam", "aws-iam"], ["^aws_wafv?2?", "aws-waf"], ["^aws_acm", "aws-certificate"],
    ["^aws_efs", "aws-efs"], ["^aws_ebs", "aws-ebs"], ["^aws_(vpc|subnet|nat_gateway|internet_gateway|security_group|eip)", "aws-vpc"],
    ["^aws_bedrock", "aws-bedrock"], ["^aws_glue", "aws-glue"], ["^aws_athena", "aws-athena"],
    ["^google_compute_(instance|region_instance)", "gcp-compute-engine"], ["^google_cloud_run|^google_cloudfunctions", "gcp-cloud-run"],
    ["^google_container", "gcp-gke"], ["^google_storage", "gcp-cloud-storage"], ["^google_sql", "gcp-cloud-sql"],
    ["^google_spanner", "gcp-spanner"], ["^google_alloydb", "gcp-alloydb"], ["^google_bigquery", "gcp-bigquery"],
    ["^google_vertex", "gcp-vertex-ai"], ["^google_apigee|^google_api_gateway", "gcp-apigee"], ["^google_pubsub|^google_cloud_tasks", "gcp-integration"],
    ["^google_compute", "gcp-networking"], ["^google_(redis|firestore)", "gcp-databases"], ["^google_(secret|kms|iam|service_account)", "gcp-security"],
    ["^azurerm_(linux_|windows_)?function_app", "azure-functions"], ["^azurerm_(linux_|windows_)?web_app|^azurerm_(app_service|service_plan)", "azure-app-service"],
    ["^azurerm_(linux_|windows_)?virtual_machine", "azure-vm"], ["^azurerm_storage", "azure-storage"], ["^azurerm_mssql|^azurerm_sql", "azure-sql-database"],
    ["^azurerm_cosmosdb", "azure-cosmos-db"], ["^azurerm_postgresql", "azure-postgresql"], ["^azurerm_mysql", "azure-mysql"],
    ["^azurerm_redis", "azure-redis"], ["^azurerm_servicebus", "azure-service-bus"], ["^azurerm_eventhub", "azure-event-hubs"],
    ["^azurerm_eventgrid", "azure-event-grid"], ["^azurerm_api_management", "azure-api-management"], ["^azurerm_lb", "azure-load-balancer"],
    ["^azurerm_application_gateway", "azure-application-gateway"], ["^azurerm_virtual_network", "azure-vnet"], ["^azurerm_subnet", "azure-subnet"],
    ["^azurerm_kubernetes", "azure-aks"], ["^azurerm_container_registry", "azure-container-registry"], ["^azurerm_container_app", "azure-container-apps"],
    ["^azurerm_container_group", "azure-container-instances"], ["^azurerm_key_vault", "azure-key-vault"], ["^azurerm_logic_app", "azure-logic-apps"],
    ["^azurerm_(cdn_)?frontdoor", "azure-front-door"], ["^azurerm_cdn", "azure-cdn"], ["^azurerm_(private_)?dns", "azure-dns"],
    ["^azurerm_monitor", "azure-monitor"], ["^azurerm_application_insights", "azure-app-insights"], ["^azurerm_resource_group", "azure-resource-group"],
    ["^azurerm_cognitive", "azure-openai"], ["^azurerm_static", "azure-static-web-apps"], ["^azurerm_log_analytics", "azure-log-analytics"],
    ["^azurerm_firewall", "azure-firewall"], ["^kubernetes_deployment", "k8s-deployment"], ["^kubernetes_stateful_set", "k8s-statefulset"],
    ["^kubernetes_daemon_?set", "k8s-daemonset"], ["^kubernetes_job", "k8s-job"], ["^kubernetes_cron_job", "k8s-cronjob"],
    ["^kubernetes_service_account", "k8s-serviceaccount"], ["^kubernetes_service", "k8s-service"], ["^kubernetes_ingress", "k8s-ingress"],
    ["^kubernetes_config_map", "k8s-configmap"], ["^kubernetes_secret", "k8s-secret"], ["^kubernetes_persistent_volume_claim", "k8s-pvc"],
    ["^kubernetes_persistent_volume", "k8s-pv"], ["^kubernetes_horizontal_pod_autoscaler", "k8s-hpa"], ["^kubernetes_namespace", "k8s-namespace"],
    ["^kubernetes_(pod|replica|manifest)", "k8s-pod"],
  ] as const
).map(([pattern, icon]) => [new RegExp(pattern), icon]);

/** Real parts of a system whose type names look like plumbing. */
export const KEPT = /^(aws_cloudwatch_event_rule|aws_wafv2?_web_acl|aws_waf(regional)?_web_acl)$/;

/** Supporting resources that would bury the picture. */
export const NOISE =
  /^(random_|null_|local_|time_|tls_|archive_|template_)|_(policy|policy_attachment|role_policy|role_assignment|iam_member|iam_binding|permission|association|route|route_table|rule|log_group|log_stream|public_access_block|versioning|server_side_encryption_configuration|lifecycle_configuration|ownership_controls|acl|cors_configuration|parameter_group|subnet_group|alias|version|stage|deployment|method|method_response|integration_response|resource|route_response)$|^aws_iam_(role|instance_profile)$|^aws_security_group|^azurerm_network_security|^google_project_(service|iam)|^kubernetes_(role|role_binding|cluster_role|cluster_role_binding|service_account|limit_range|resource_quota)(_v\d+)?$|^github_(team_|branch_|repository_(collaborator|file|webhook|ruleset))/;

/** Resources that hold others: VPCs, subnets and the like become groups. */
export const CONTAINERS = /^(aws_vpc|aws_subnet|azurerm_resource_group|azurerm_virtual_network|azurerm_subnet|aws_default_vpc|aws_default_subnet|google_compute_network|google_compute_subnetwork|kubernetes_namespace(_v\d+)?|digitalocean_vpc|hcloud_network|linode_vpc|vultr_vpc2?|openstack_networking_(network|subnet)_v2|oci_core_(vcn|virtual_network|subnet)|alicloud_(vpc|vswitch)|ibm_is_(vpc|subnet)|yandex_vpc_(network|subnet)|tencentcloud_(vpc|subnet)|scaleway_vpc(_private_network)?|exoscale_private_network|civo_network)$/;

/** Hidden resources that join two others: the arguments naming the source and the target. */
export const CONNECTORS: Record<string, [from: string, to: string]> = {
  aws_lambda_event_source_mapping: ["event_source_arn", "function_name"],
  aws_sns_topic_subscription: ["topic_arn", "endpoint"],
  aws_apigatewayv2_integration: ["api_id", "integration_uri"],
  aws_api_gateway_integration: ["rest_api_id", "uri"],
  aws_s3_bucket_notification: ["bucket", "lambda_function|queue|topic"],
  aws_cloudwatch_event_target: ["rule", "arn"],
  aws_lb_listener: ["load_balancer_arn", "default_action"],
  aws_alb_listener: ["load_balancer_arn", "default_action"],
  aws_lb_target_group_attachment: ["target_group_arn", "target_id"],
  aws_alb_target_group_attachment: ["target_group_arn", "target_id"],
  aws_lb_listener_rule: ["listener_arn", "action"],
  aws_alb_listener_rule: ["listener_arn", "action"],
  aws_lambda_permission: ["source_arn", "function_name"],
  aws_wafv2_web_acl_association: ["web_acl_arn", "resource_arn"],
};

/** Hidden resources whose references pass to whoever refers to them. */
export const FOLDED = /^(aws_ecs_task_definition|aws_(lb|alb)_target_group|aws_launch_(template|configuration)|azurerm_network_interface|aws_s3_object|aws_s3_bucket_object)$/;

/** `aws_lb_target_group` to `lb target group`. */
export const typeName = (type: string) => type.replace(/^[a-z0-9-]+_/, "").replaceAll("_", " ");
