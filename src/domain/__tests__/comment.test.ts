import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { COMMENT_MAX, planComment } from "@/domain/share/comment";
import { readTerraform } from "@/domain/terraform/read";
import type { Resource, Snapshot } from "@/domain/terraform/types";

const sample = readTerraform(readFileSync("public/samples/sample.plan.json", "utf8"));
const plan = (resources: Partial<Resource>[]) => ({ kind: "plan", format: "plan-json", outputs: [], drift: [], warnings: [], resources: resources.map((r) => ({ mode: "managed", type: "aws_instance", name: "a", attributes: [], refs: [], ...r })) }) as Snapshot;

test("says what is destroyed first, and draws the changes", () => {
  const text = planComment(sample, { name: "shop", commit: "0123456789" });
  expect(text).toContain("**2 to destroy, 2 to replace, 4 to update, 3 to create**");
  expect(text).toMatch(/\[!CAUTION\]\n> \*\*Data may be lost\.\*\* 4 resources will be destroyed or replaced\.\n>\n> - \*\*Holds a database/);
  expect(text).toMatch(/```mermaid\nflowchart LR\n[\s\S]+```/);
  expect(text).toContain("All 11 changes");
  expect(text).toContain("Commit 0123456 ");
});

test("holds names but no values", () => {
  const text = planComment(sample, { name: "shop" });
  const values = sample.resources.flatMap((r) => r.attributes).flatMap((a) => [a.before, a.after]).filter((v): v is string => !!v && v.length > 12 && !sample.resources.some((r) => r.address.includes(v)));
  expect(values.length).toBeGreaterThan(20);
  expect(values.filter((v) => text.includes(v))).toEqual([]);
});

test("nothing in a name becomes Markdown, HTML or Mermaid", () => {
  const key = 'x"]\n```\n@team <img src=x> |[a](b) %%{init}%%';
  const text = planComment(plan([{ address: `aws_instance.a["${key}"]`, key, action: "delete" }]), { name: "a`b --> <b>" });
  expect(text).not.toMatch(/@team|<img|\]\(b\)/);
  expect(text.split("```")[1]).not.toMatch(/%%|\]\n/);
  expect(text.match(/```/g)).toHaveLength(2);
});

test("fits into a comment", () => {
  const many = planComment(plan(Array.from({ length: 3000 }, (_, i) => ({ address: `module.a.aws_instance.${"n".repeat(300)}${i}`, name: `n${i}`, action: "delete" as const }))), { name: "a" });
  expect(many.length).toBeLessThanOrEqual(COMMENT_MAX);
  expect(many).toContain("3000 to destroy");
  const linked = planComment(sample, { name: "a", link: `https://x/#${"a".repeat(COMMENT_MAX)}` });
  expect(linked).toContain("too large for a link");
  expect(planComment(plan([{ address: "aws_instance.a", action: "none" }]), { name: "a" })).toContain("**No changes**");
});
