import type { DiagramEdge, DiagramGroup, DiagramNode } from "@/domain/diagram/types";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export type Point = { x: number; y: number };
export type SceneNode = DiagramNode & Box;

export interface Scene extends Box {
  nodes: SceneNode[];
  groups: (DiagramGroup & Box)[];
  edges: (DiagramEdge & { points: Point[]; labelAt?: Point })[];
}

export const viewBox = (s: Scene) => `${s.x} ${s.y} ${s.width} ${s.height}`;
