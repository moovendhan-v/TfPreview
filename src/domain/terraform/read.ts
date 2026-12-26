import { bare, parseAddress } from "./address";
import { readPlanText } from "./plan-text";
import { readReferences } from "./references";
import type { Action, OutputChange, Reference, Resource, Snapshot } from "./types";
import { compare, marksFromPaths, pathText } from "./values";

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);

export class ReadError extends Error {}

/** Any of the files Terraform and OpenTofu write, told apart by what is in them. */
export function readTerraform(source: string): Snapshot {
  const trimmed = source.replace(/^\uFEFF/, "").trim();
  if (!trimmed) throw new ReadError("The file is empty.");
  if (trimmed.startsWith("PK")) throw new ReadError("This is a binary plan file. Convert it first: terraform show -json tfplan > plan.json");
  if (!trimmed.startsWith("{")) {
    const plan = readPlanText(trimmed);
    if (plan) return plan;
    throw new ReadError("No Terraform plan or state found here. Use the output of terraform show -json, a .tfstate file, or the text of terraform plan.");
  }
  let json: Json;
  try {
    json = obj(JSON.parse(trimmed));
  } catch (e) {
    throw new ReadError(`This is not complete JSON: ${(e as Error).message}`);
  }
  if ("resource_changes" in json || "planned_values" in json) return readPlan(json);
  if ("values" in json) return readStateJson(json);
  if (json.version === 4) return readStateFile(json);
  if ("version" in json && "terraform_version" in json) throw new ReadError(`State files of version ${json.version} are not supported. Run terraform show -json to get a current one.`);
  // `terraform show -json` of an empty state has nothing but its versions.
  if ("format_version" in json) return { kind: "state", format: "state-json", terraformVersion: text(json.terraform_version), resources: [], outputs: [], drift: [], warnings: [] };
  throw new ReadError("This JSON is not a Terraform plan or state.");
}

const REASONS: Record<string, string> = {
  replace_because_tainted: "It is marked as tainted, so it has to be made again.",
  replace_because_cannot_update: "A changed argument cannot be updated in place.",
  replace_by_request: "Replacement was asked for with -replace.",
  replace_by_triggers: "Something in replace_triggered_by changed.",
  delete_because_no_resource_config: "It is no longer in the configuration.",
  delete_because_no_module: "Its module is no longer in the configuration.",
  delete_because_wrong_repetition: "Its count or for_each no longer fits its address.",
  delete_because_count_index: "Its index is outside the current count.",
  delete_because_each_key: "Its key is no longer in for_each.",
  delete_because_no_move_target: "It was moved to an address that is not in the configuration.",
  read_because_config_unknown: "Its arguments are only known after apply.",
  read_because_dependency_pending: "Something it depends on has changes.",
};

function actionOf(actions: unknown[]): Action {
  if (actions.includes("create") && actions.includes("delete")) return "replace";
  const [a] = actions;
  return a === "create" || a === "update" || a === "delete" || a === "read" ? a : "none";
}

/** All resources of a `values` tree, with those of its modules. */
function flatten(module: Json): Json[] {
  return [...arr(module.resources).map(obj), ...arr(module.child_modules).flatMap((m) => flatten(obj(m)))];
}

type Values = Map<string, Json>;

/** Which arguments of one resource hold the id or ARN of another. */
function evidence(values: Values) {
  const texts = new Map<string, [string, string][]>();
  return (from: Resource, to: Resource): string[] => {
    if (!texts.has(from.address)) texts.set(from.address, Object.entries(values.get(from.address) ?? {}).filter(([k]) => k !== "id" && k !== "arn").map(([k, v]) => [k, JSON.stringify(v) ?? ""]));
    const target = values.get(to.address);
    // An ARN also counts inside a longer text, such as a policy.
    const [id, arn] = [text(target?.id), text(target?.arn)];
    return texts.get(from.address)!.filter(([, v]) => (id && id.length > 3 && v.includes(`"${id}"`)) || (arn && v.includes(arn))).map(([k]) => k);
  };
}

/** From addresses as configured to the instances they mean. */
function connect(resources: Resource[], refsOf: (r: Resource) => Reference[], values: Values) {
  const exact = new Map(resources.map((r) => [r.address, r]));
  const byBare = new Map<string, Resource[]>();
  for (const r of resources) byBare.set(bare(r.address), [...(byBare.get(bare(r.address)) ?? []), r]);
  const names = evidence(values);
  for (const r of resources) {
    const found = new Map<string, Reference>();
    for (const ref of refsOf(r)) {
      const one = exact.get(ref.to);
      const all = one ? [one] : (byBare.get(bare(ref.to)) ?? []);
      const near = all.filter((x) => x.module === r.module);
      const pool = near.length ? near : all;
      // The values say which of several instances is meant; otherwise the one with the same key most likely is.
      const named = pool.length > 1 ? pool.filter((x) => names(r, x).length) : [];
      const same = r.key === undefined ? [] : pool.filter((x) => x.key === r.key);
      for (const x of named.length ? named : same.length ? same : pool) {
        if (x === r) continue;
        const by = ref.via ? [ref.via] : names(r, x);
        for (const via of by.length ? by : [undefined]) found.set(`${x.address}|${via}`, { to: x.address, via });
      }
    }
    r.refs = [...found.values()];
  }
}

/** A state lists everything a resource depends on, however far away. Keep what is named directly or reached no other way. */
function onlyDirect(resources: Resource[]) {
  const all = new Map(resources.map((r) => [r.address, new Set(r.refs.map((x) => x.to))]));
  for (const r of resources) {
    const mine = [...all.get(r.address)!];
    r.refs = r.refs.filter((x) => x.via || !mine.some((other) => other !== x.to && all.get(other)?.has(x.to)));
  }
}

function readPlan(json: Json): Snapshot {
  const configured = readReferences(json.configuration);
  const prior = flatten(obj(obj(obj(json.prior_state).values).root_module));
  const recorded = new Map(prior.map((r) => [String(r.address), arr(r.depends_on).map((to) => ({ to: String(to) }))]));

  const resources = arr(json.resource_changes).map(obj).map((rc): Resource => {
    const change = obj(rc.change);
    const action = actionOf(arr(change.actions));
    const forces = new Set(arr(change.replace_paths).map(pathText));
    const address = String(rc.address);
    const at = parseAddress(address);
    return {
      address,
      module: text(rc.module_address) ?? at?.module,
      mode: rc.mode === "data" ? "data" : "managed",
      type: String(rc.type ?? at?.type ?? "unknown"),
      name: String(rc.name ?? at?.name ?? address),
      key: rc.index === undefined || rc.index === null ? undefined : String(rc.index),
      provider: text(rc.provider_name),
      action,
      createFirst: action === "replace" && arr(change.actions)[0] === "create",
      reason: REASONS[String(rc.action_reason)],
      movedFrom: text(rc.previous_address),
      imported: "importing" in change && change.importing !== null,
      attributes: compare(change.before, change.after, { beforeSecret: change.before_sensitive, afterSecret: change.after_sensitive, unknown: change.after_unknown, forces }),
      refs: [],
    };
  });
  // Data sources that were read while planning are not changes, but others are connected through them.
  const listed = new Set(resources.map((r) => r.address));
  for (const v of prior) if (v.mode === "data" && !listed.has(String(v.address))) resources.push(fromValues(v));

  const values: Values = new Map([
    ...prior.map((v) => [String(v.address), obj(v.values)] as const),
    ...arr(json.resource_changes).map(obj).map((rc) => {
      const { before, after } = obj(rc.change);
      return [String(rc.address), { ...obj(before), ...Object.fromEntries(Object.entries(obj(after)).filter(([, v]) => v !== null)) }] as const;
    }),
  ]);
  connect(resources, (r) => configured.get(bare(r.address)) ?? recorded.get(r.address) ?? [], values);
  return {
    kind: "plan",
    format: "plan-json",
    terraformVersion: text(json.terraform_version),
    resources,
    outputs: Object.entries(obj(json.output_changes)).map(([name, c]) => {
      const change = obj(c);
      const sensitive = change.before_sensitive === true || change.after_sensitive === true;
      return output(name, change.before, change.after, sensitive, change.after_unknown === true || Object.keys(obj(change.after_unknown)).length > 0);
    }).filter((o) => o !== null),
    prior: prior.length ? readStateJson({ ...obj(json.prior_state), terraform_version: json.terraform_version }) : undefined,
    drift: arr(json.resource_drift).map((d) => String(obj(d).address)),
    warnings: [
      ...(json.errored === true ? ["Terraform reported an error while making this plan, so it is incomplete."] : []),
      ...(json.complete === false ? ["Terraform left some changes out of this plan. Another plan is needed after apply."] : []),
      ...(!json.configuration ? ["This plan has no configuration, so connections may be missing."] : []),
    ],
  };
}

function output(name: string, before: unknown, after: unknown, sensitive: boolean, unknown = false): OutputChange | null {
  const show = (v: unknown) => (v === undefined || v === null ? undefined : sensitive ? "(sensitive)" : typeof v === "string" ? v : JSON.stringify(v));
  const [b, a] = [show(before), unknown ? "(known after apply)" : show(after)];
  if (b === undefined && a === undefined) return null;
  const same = !unknown && JSON.stringify(before) === JSON.stringify(after);
  return { path: name, before: b, after: a, sensitive, kind: same ? "same" : b === undefined ? "add" : a === undefined ? "remove" : "change" };
}

function fromValues(v: Json): Resource {
  const address = String(v.address);
  return {
    address,
    module: parseAddress(address)?.module,
    mode: v.mode === "data" ? "data" : "managed",
    type: String(v.type),
    name: String(v.name),
    key: v.index === undefined ? undefined : String(v.index),
    provider: text(v.provider_name),
    action: "none",
    tainted: v.tainted === true,
    attributes: compare(v.values, v.values, { beforeSecret: v.sensitive_values }),
    refs: [],
  };
}

const stateOutputs = (outputs: unknown) =>
  Object.entries(obj(outputs)).map(([name, o]) => output(name, obj(o).value, obj(o).value, obj(o).sensitive === true)).filter((o) => o !== null);

function readStateJson(json: Json): Snapshot {
  const values = obj(json.values);
  const all = flatten(obj(values.root_module));
  const resources = all.map(fromValues);
  const depends = new Map(all.map((r) => [String(r.address), arr(r.depends_on).map((to) => ({ to: String(to) }))]));
  connect(resources, (r) => depends.get(r.address) ?? [], new Map(all.map((r) => [String(r.address), obj(r.values)])));
  onlyDirect(resources);
  return { kind: "state", format: "state-json", terraformVersion: text(json.terraform_version), resources, outputs: stateOutputs(values.outputs), drift: [], warnings: [] };
}

function readStateFile(json: Json): Snapshot {
  const depends = new Map<string, Reference[]>();
  const values: Values = new Map();
  const resources = arr(json.resources).map(obj).flatMap((r) =>
    arr(r.instances).map(obj).filter((i) => !i.deposed).map((i): Resource => {
      const key = i.index_key;
      const index = key === undefined || key === null ? "" : typeof key === "number" ? `[${key}]` : `[${JSON.stringify(key)}]`;
      const address = `${r.module ? `${r.module}.` : ""}${r.mode === "data" ? "data." : ""}${r.type}.${r.name}${index}`;
      values.set(address, obj(i.attributes));
      depends.set(address, arr(i.dependencies).map((to) => ({ to: String(to) })));
      return {
        address,
        module: text(r.module),
        mode: r.mode === "data" ? "data" : "managed",
        type: String(r.type),
        name: String(r.name),
        key: index ? String(key) : undefined,
        provider: /provider\["([^"]+)"\]/.exec(String(r.provider))?.[1],
        action: "none",
        tainted: i.status === "tainted",
        attributes: compare(i.attributes, i.attributes, { beforeSecret: marksFromPaths(i.sensitive_attributes) }),
        refs: [],
      };
    }),
  );
  connect(resources, (r) => depends.get(r.address) ?? [], values);
  onlyDirect(resources);
  return { kind: "state", format: "tfstate", terraformVersion: text(json.terraform_version), resources, outputs: stateOutputs(json.outputs), drift: [], warnings: [] };
}
