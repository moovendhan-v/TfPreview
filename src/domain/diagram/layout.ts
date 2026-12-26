import { layoutGraph } from "@/domain/layout/graph";
import type { Scene } from "@/domain/layout/types";
import type { Action } from "@/domain/terraform/types";
import { ACTION } from "./actions";
import type { Picture } from "./build";

/** Drawn as its last line, in the colour of the action. */
export const actionLine = (action: Action | undefined) => (action && action !== "none" ? ACTION[action].label : undefined);

export const layoutPicture = (p: Picture): Promise<Scene> =>
  layoutGraph({ ...p.diagram, nodes: p.diagram.nodes.map((n) => ({ ...n, note: [n.note, actionLine(p.actions.get(n.id))].filter(Boolean).join("\n") })) });
