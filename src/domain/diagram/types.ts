export interface DiagramNode {
  id: string;
  label: string;
  /** Small text under the name. */
  note?: string;
  /** The resource type whose icon it gets. */
  icon?: string;
  /** Id of the containing group. */
  parent?: string;
}

export interface DiagramGroup {
  id: string;
  label: string;
  icon?: string;
  parent?: string;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
  dashed: boolean;
}

export interface Diagram {
  nodes: DiagramNode[];
  groups: DiagramGroup[];
  edges: DiagramEdge[];
}
