import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { decode, encode, LINK_MAX, linkTo } from "@/domain/share/codec";
import { readTerraform } from "@/domain/terraform/read";
import type { Snapshot } from "@/domain/terraform/types";

const snapshot = readTerraform(readFileSync("public/samples/sample.plan.json", "utf8"));
const inLink = (url: string) => decode(new URL(url).hash.slice(1));

describe("links", () => {
  it("bring back what went in", async () => {
    const { url, without } = await linkTo("https://example.com/app/", { name: "tfplan", snapshot });
    expect(url).toMatch(/^https:\/\/example\.com\/app\/#[\w-]+$/);
    expect(without).toEqual([]);
    expect(await inLink(url)).toEqual(JSON.parse(JSON.stringify({ name: "tfplan", snapshot })));
  });
  it("hold no secrets", async () => {
    expect(readFileSync("public/samples/sample.plan.json", "utf8")).toContain("not-a-real-one");
    expect(JSON.stringify(await inLink((await linkTo("https://example.com", { name: "x", snapshot })).url))).not.toContain("not-a-real-one");
  });
  it("leave out what matters least when too long", async () => {
    const noise = () => Array.from({ length: 40 }, () => Math.random().toString(36).slice(2)).join("");
    const large: Snapshot = { ...snapshot, resources: snapshot.resources.map((r) => ({ ...r, attributes: [...r.attributes, ...Array.from({ length: 120 }, (_, i) => ({ path: `x${i}`, kind: "same" as const, before: noise(), after: noise() }))] })) };
    const { url, without } = await linkTo("https://example.com", { name: "x", snapshot: large });
    expect(url.length).toBeLessThan(LINK_MAX);
    expect(without).toContain("unchanged arguments");
    expect((await inLink(url)).snapshot.resources).toHaveLength(snapshot.resources.length);
  });
  it("are refused when damaged or not what the app expects", async () => {
    const good = await encode({ name: "x", snapshot });
    await expect(decode(good.slice(0, -20))).rejects.toThrow("damaged");
    await expect(decode("section-2")).rejects.toThrow("damaged");
    await expect(decode("%%%")).rejects.toThrow("damaged");
    await expect(decode(await encode({ name: "x", snapshot: { ...snapshot, resources: [{ address: 1 }] } as unknown as Snapshot }))).rejects.toThrow("damaged");
  });
});
