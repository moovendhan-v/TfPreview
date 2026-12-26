import { describe, expect, it } from "vitest";
import { buildPicture } from "@/domain/diagram/build";
import { PROVIDERS } from "@/domain/icons/providers";
import { CLOUD, resourceIcon } from "@/domain/icons/registry";
import { ICONS } from "@/domain/terraform/catalog";
import { layoutGraph } from "@/domain/layout/graph";
import { readTerraform } from "@/domain/terraform/read";
import mixed from "./fixtures/mixed.plan.json";

const what = (type: string) => {
  const icon = resourceIcon(type);
  return icon.kind === "cloud" ? icon.name : icon.kind;
};

describe("icons", () => {
  it("exist for everything the catalog names", () => {
    for (const [pattern, name] of ICONS) expect(CLOUD[name], `${pattern}`).toBeDefined();
  });
  it("come from the vendor, then the provider, then the kind of resource", () => {
    expect(what("aws_s3_bucket")).toBe("aws-s3");
    expect(what("azurerm_kubernetes_cluster")).toBe("azure-aks");
    expect(what("google_container_cluster")).toBe("gcp-gke");
    expect(what("kubernetes_deployment_v1")).toBe("k8s-deployment");
    expect(what("kubernetes_service_account")).toBe("k8s-serviceaccount");
    for (const type of ["datadog_monitor", "cloudflare_record", "digitalocean_droplet", "github_repository", "helm_release", "mongodbatlas_cluster", "hcloud_server"]) expect(what(type)).toBe("logo");
    for (const type of ["oci_core_instance", "somebody_database", "aws_quicksight_dashboard", "x"]) expect(what(type)).toBe("general");
  });
  it("give each provider a logo or a colour", () => {
    for (const [name, p] of Object.entries(PROVIDERS)) expect(p.logo ?? p.color, name).toBeDefined();
  });
});

describe("several providers", () => {
  const plan = readTerraform(JSON.stringify(mixed));
  const picture = (grouping: "network" | "provider") => buildPicture(plan, { grouping, supporting: false, unchanged: true }).diagram;
  it("connects across them", () => expect(picture("network").edges.map((e) => `${e.from} -> ${e.to}`)).toEqual(expect.arrayContaining(["cloudflare_record.www -> digitalocean_loadbalancer.web", "helm_release.api -> google_sql_database_instance.main"])));
  it("frames their own networks", () => expect(picture("network").groups.map((g) => g.id).sort()).toEqual(["azurerm_resource_group.main", "digitalocean_vpc.main", "kubernetes_namespace.shop"]));
  it("groups by provider", () => expect(picture("provider").groups.map((g) => g.label)).toEqual(expect.arrayContaining(["Google Cloud", "Azure", "DigitalOcean", "Kubernetes", "Cloudflare", "Datadog"])));
});

it("draws a plan of nothing but roles", () => {
  const roles = readTerraform(JSON.stringify({ resource_changes: [{ address: "aws_iam_role.a", mode: "managed", type: "aws_iam_role", name: "a", change: { actions: ["create"], after: { name: "a" } } }] }));
  expect(buildPicture(roles, { grouping: "network", supporting: false, unchanged: true }).diagram.nodes).toHaveLength(1);
});

it("never lays cards over each other", async () => {
  const plan = readTerraform(JSON.stringify(mixed));
  for (const grouping of ["network", "provider"] as const) {
    const { nodes, width, height } = await layoutGraph(buildPicture(plan, { grouping, supporting: true, unchanged: true }).diagram);
    for (const a of nodes) {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.width <= width && a.y + a.height <= height).toBe(true);
      for (const b of nodes) if (a !== b) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.id} ${b.id}`).toBe(true);
    }
  }
});
