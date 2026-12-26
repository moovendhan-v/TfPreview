import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildPicture } from "@/domain/diagram/build";
import { layoutPicture } from "@/domain/diagram/layout";
import { parseAddress } from "@/domain/terraform/address";
import { readTerraform } from "@/domain/terraform/read";
import type { Snapshot } from "@/domain/terraform/types";
import { compare, SECRET, UNKNOWN } from "@/domain/terraform/values";

/** Written by a real Terraform run; see README. */
const file = (name: string) => readFileSync(path.resolve(import.meta.dirname, name), "utf8");
const plan = readTerraform(file("../../../public/samples/plan.json"));
const state = readTerraform(file("../../../public/samples/state.json"));
const raw = readTerraform(file("fixtures/shop.tfstate"));
const text = readTerraform(file("fixtures/plan.txt"));

const actions = (s: Snapshot) => Object.fromEntries(s.resources.filter((r) => r.action !== "none").map((r) => [r.address, r.action]));
const get = (s: Snapshot, address: string) => s.resources.find((r) => r.address === address)!;
const edges = (s: Snapshot, unchanged = true) =>
  buildPicture(s, { grouping: "network", supporting: false, unchanged }).diagram.edges.map((e) => `${e.from} ${e.dashed ? "~>" : "->"} ${e.to}`);

const EXPECTED = {
  "aws_cloudwatch_log_group.api": "create",
  "aws_db_instance.main": "replace",
  "aws_dynamodb_table.sessions": "delete",
  "aws_ecs_service.api": "update",
  "aws_ecs_task_definition.api": "replace",
  "aws_elasticache_replication_group.sessions": "create",
  "aws_elasticache_subnet_group.main": "create",
  "aws_s3_bucket_versioning.uploads": "update",
  "aws_sns_topic.legacy_events": "delete",
  "module.jobs.aws_lambda_function.worker": "update",
  "module.jobs.aws_sqs_queue.jobs": "update",
};

describe("plan", () => {
  it("reads every action", () => expect(actions(plan)).toEqual(EXPECTED));
  it("reads the same from the text of a plan", () => expect(actions(text)).toEqual(EXPECTED));

  it("says what forces a replacement", () => {
    const forced = (s: Snapshot) => get(s, "aws_db_instance.main").attributes.filter((a) => a.forces).map((a) => [a.path, a.before, a.after]);
    expect(forced(plan)).toEqual([["username", "shop", "shop_admin"]]);
    expect(forced(text)).toEqual([["username", "shop", "shop_admin"]]);
  });

  it("explains a removal", () => expect(get(plan, "aws_sns_topic.legacy_events").reason).toMatch(/no longer in the configuration/));

  it("shows changed values and what is not known yet", () => {
    const queue = get(plan, "module.jobs.aws_sqs_queue.jobs").attributes;
    expect(queue.find((a) => a.path === "visibility_timeout_seconds")).toMatchObject({ kind: "change", before: "180", after: "360" });
    expect(get(plan, "aws_elasticache_replication_group.sessions").attributes.find((a) => a.path === "arn")?.after).toBe(UNKNOWN);
  });
});

describe("state", () => {
  it("reads the raw file like the output of show", () => {
    const order = (s: Snapshot) => s.resources.map((r) => r.address).sort();
    expect(order(raw)).toEqual(order(state));
    expect(edges(raw).sort()).toEqual(edges(state).sort());
    expect(actions(raw)).toEqual({});
  });
});

describe("secrets", () => {
  it("never leave the reader", () => {
    for (const s of [plan, state, raw, text]) expect(JSON.stringify(s)).not.toContain("not-a-real-one");
    expect(get(raw, "aws_db_instance.main").attributes.find((a) => a.path === "password")?.before).toBe(SECRET);
  });
  it("are found by name when nothing marks them", () => expect(compare({ config: { api_key: "abc" } }, { config: { api_key: "def" } })).toEqual([{ path: "config.api_key", kind: "change", before: SECRET, after: SECRET }]));
});

describe("values", () => {
  it("looks into JSON written as text", () => {
    const task = (tag: string) => ({ container_definitions: JSON.stringify([{ image: `api:${tag}`, environment: [{ name: "API_TOKEN", value: "abc" }] }]) });
    expect(compare(task("1"), task("2"))).toEqual([
      { path: "container_definitions[0].image", kind: "change", before: "api:1", after: "api:2" },
      { path: "container_definitions[0].environment[0].name", kind: "same", before: "API_TOKEN", after: "API_TOKEN" },
      { path: "container_definitions[0].environment[0].value", kind: "same", before: SECRET, after: SECRET },
    ]);
  });
});

describe("picture", () => {
  it("connects through what is not drawn", () => {
    for (const s of [plan, state]) {
      const all = edges(s);
      expect(all).toContain("aws_lb.web -> aws_ecs_service.api");
      expect(all).toContain("module.jobs.aws_sqs_queue.jobs -> module.jobs.aws_lambda_function.worker");
      expect(all).toContain("module.jobs.aws_lambda_function.worker ~> aws_s3_bucket.uploads");
    }
  });

  it("shows a replaced step in between, and looks through one that stays", () => {
    expect(edges(state)).toContain("aws_ecs_service.api -> aws_db_instance.main");
    expect(edges(plan)).toEqual(expect.arrayContaining(["aws_ecs_service.api -> aws_ecs_task_definition.api", "aws_ecs_task_definition.api -> aws_db_instance.main"]));
  });

  it("puts resources into their network", () => {
    const { diagram } = buildPicture(plan, { grouping: "network", supporting: false, unchanged: true });
    expect(diagram.groups.map((g) => g.id)).toContain("aws_vpc.main");
    // It spans both private subnets.
    expect(diagram.nodes.find((n) => n.id === "aws_db_instance.main")?.parent).toBe("aws_vpc.main");
  });

  it("draws one arrow between a load balancer and its service, and no empty subnets", () => {
    for (const s of [plan, state]) expect(edges(s)).not.toContain("aws_ecs_service.api -> aws_lb.web");
    expect(buildPicture(state, { grouping: "network", supporting: false, unchanged: true }).diagram.nodes.some((n) => n.id.startsWith("aws_subnet"))).toBe(false);
  });

  it("lays out many resources", async () => {
    const block = (i: number) => ({ address: `aws_sqs_queue.q${i}`, mode: "managed", type: "aws_sqs_queue", name: `q${i}`, change: { actions: ["create"], after: { name: `q${i}` } } });
    const big = readTerraform(JSON.stringify({ format_version: "1.2", resource_changes: Array.from({ length: 200 }, (_, i) => block(i)), configuration: { root_module: { resources: Array.from({ length: 200 }, (_, i) => ({ address: `aws_sqs_queue.q${i}`, expressions: i ? { redrive_policy: { references: [`aws_sqs_queue.q${i >> 1}`] } } : {} })) } } }));
    const scene = await layoutPicture(buildPicture(big, { grouping: "network", supporting: false, unchanged: true }));
    expect(scene.nodes).toHaveLength(200);
    expect(scene.edges).toHaveLength(199);
  });

  it("puts resources into their module", () => {
    const { diagram } = buildPicture(plan, { grouping: "module", supporting: false, unchanged: true });
    expect(diagram.groups.map((g) => g.id)).toEqual(["group:module.jobs"]);
  });

  it("always draws what is destroyed or replaced, and counts what it hides", () => {
    const p = buildPicture(plan, { grouping: "network", supporting: false, unchanged: false });
    expect(p.diagram.nodes.map((n) => n.id)).toContain("aws_ecs_task_definition.api");
    expect(p.hidden.changed).toBeGreaterThanOrEqual(3);
  });
});

describe("addresses", () => {
  it("reads keys with dots and nested modules", () => {
    expect(parseAddress('module.a["x.y"].module.b.aws_s3_bucket.logs["eu.west"]')).toEqual({ module: 'module.a["x.y"].module.b', mode: "managed", type: "aws_s3_bucket", name: "logs", key: "eu.west" });
    expect(parseAddress("data.aws_ami.x")?.mode).toBe("data");
    expect(parseAddress("hello")).toBeNull();
  });
});

describe("other files", () => {
  it("says what is wrong", () => {
    expect(() => readTerraform("")).toThrow(/empty/);
    expect(() => readTerraform("PK\u0003\u0004")).toThrow(/terraform show -json/);
    expect(() => readTerraform('{"a":1}')).toThrow(/not a Terraform/);
    expect(() => readTerraform('{"a":')).toThrow(/not complete JSON/);
    expect(() => readTerraform("hello")).toThrow(/No Terraform/);
  });
  it("accepts a plan without changes", () => expect(readTerraform("No changes. Your infrastructure matches the configuration.").resources).toEqual([]));
});
