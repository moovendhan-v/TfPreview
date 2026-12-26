/** What Terraform will do. `none` is a resource that stays, or anything in a state file. */
export const ACTIONS = ["delete", "replace", "update", "create", "read", "none"] as const;
export type Action = (typeof ACTIONS)[number];

export interface AttributeChange {
  path: string;
  kind: "add" | "remove" | "change" | "same";
  /** Ready to show. Secrets never get here: they are replaced while reading the file. */
  before?: string;
  after?: string;
  /** Changing this is what makes Terraform replace the resource. */
  forces?: boolean;
}

export interface Reference {
  /** Address of another resource. */
  to: string;
  /** The argument that names it, if known. */
  via?: string;
}

export interface Resource {
  address: string;
  module?: string;
  mode: "managed" | "data";
  type: string;
  name: string;
  /** The `count` index or `for_each` key. */
  key?: string;
  provider?: string;
  action: Action;
  /** Replaced by creating the new one before the old one is destroyed. */
  createFirst?: boolean;
  /** Why Terraform chose this, in plain words. */
  reason?: string;
  movedFrom?: string;
  imported?: boolean;
  tainted?: boolean;
  attributes: AttributeChange[];
  refs: Reference[];
}

export interface OutputChange extends AttributeChange {
  sensitive: boolean;
}

export interface Snapshot {
  kind: "plan" | "state";
  /** What was read. A text plan says nothing about how resources are connected. */
  format: "plan-json" | "state-json" | "tfstate" | "plan-text";
  terraformVersion?: string;
  resources: Resource[];
  outputs: OutputChange[];
  /** Resources changed outside of Terraform since the last run. */
  drift: string[];
  warnings: string[];
  /** A plan also says what there was before it. */
  prior?: Snapshot;
}
