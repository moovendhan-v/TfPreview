import { expect, test } from "vitest";
import { buildPicture, type Grouping } from "@/domain/diagram/build";
import { foldPicture } from "@/domain/diagram/fold";
import type { Action, Resource, Snapshot } from "@/domain/terraform/types";
import { parseAddress } from "@/domain/terraform/address";

const r = (address: string, action: Action = "none", refs: string[] = []) => ({ ...parseAddress(address)!, address, action, refs: refs.map((to) => ({ to })) }) as unknown as Resource;
const service = (m: string, app: Action = "none") => [r(`module.${m}.aws_lambda_function.app`, app, [`module.${m}.aws_sqs_queue.jobs`]), r(`module.${m}.aws_sqs_queue.jobs`), r(`module.${m}.aws_s3_bucket.a`), r(`module.${m}.aws_s3_bucket.b`)];
const fold = (resources: Resource[], grouping: Grouping = "network", opened: string[] = []) =>
  foldPicture(buildPicture({ kind: "plan", resources } as unknown as Snapshot, { grouping, supporting: false, unchanged: true }), resources, new Set(opened));
const ids = (f: ReturnType<typeof fold>) => f.diagram.nodes.map((n) => n.id).sort();

test("folds modules that stay the same, and shows what a change touches", () => {
  const all = [...service("a", "update"), ...service("b")];
  expect(ids(fold(all))).toEqual(["fold:module:|module.a", "fold:module:|module.b", "module.a.aws_lambda_function.app", "module.a.aws_sqs_queue.jobs"]);
  const framed = fold(all, "module");
  expect(framed.folds.get("fold:frame:group:module.b")).toHaveLength(5);
  expect(framed.inside.get("module.b.aws_s3_bucket.a")).toBe("fold:frame:group:module.b");
  // Opened, all of it is there.
  expect(ids(fold(all, "module", ["fold:frame:group:module.b"])).filter((x) => x.startsWith("module.b"))).toHaveLength(4);
});

test("stacks copies that change alike, apart from those that do not", () => {
  const f = fold([0, 1, 2, 3, 4, 5, 6].map((i) => r(`aws_instance.node[${i}]`, i < 3 ? "none" : i < 6 ? "delete" : "create")));
  expect(f.diagram.nodes.map((n) => [n.label, f.actions.get(n.id)]).sort()).toEqual([["node ×3", "delete"], ["node ×3", "none"], ["node[6]", "create"]]);
});

test("every change is drawn or stands on a card with its own action", () => {
  const all = [...service("a", "delete"), ...service("b", "replace"), ...[0, 1, 2].map((i) => r(`aws_instance.node[${i}]`, "create"))];
  for (const grouping of ["network", "module", "provider"] as const) {
    const f = fold(all, grouping);
    for (const x of all) if (x.action !== "none") expect(f.actions.get(f.inside.get(x.address) ?? x.address)).toBe(x.action);
    const drawn = new Set([...f.diagram.nodes, ...f.diagram.groups].map((n) => n.id));
    for (const e of f.diagram.edges) expect(drawn.has(e.from) && drawn.has(e.to)).toBe(true);
    for (const n of [...f.diagram.nodes, ...f.diagram.groups]) if (n.parent) expect(drawn.has(n.parent)).toBe(true);
  }
});

test("a state keeps its outer frames", () => {
  const f = fold([r("aws_vpc.main"), ...["a", "b"].flatMap((s) => [r(`aws_subnet.${s}`, "none", ["aws_vpc.main"]), ...["x", "y"].map((n) => r(`aws_instance.${s}${n}`, "none", [`aws_subnet.${s}`]))])]);
  expect(f.diagram.groups.map((g) => g.id)).toEqual(["aws_vpc.main"]);
  expect(f.diagram.nodes.map((n) => n.id).sort()).toEqual(["fold:frame:aws_subnet.a", "fold:frame:aws_subnet.b"]);
});
