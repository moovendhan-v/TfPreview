import type { MouseEvent } from "react";
import { ACTION } from "@/domain/diagram/actions";
import type { View } from "@/components/diagram/use-view";
import { viewBox, type Scene } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";
import type { Action } from "@/domain/terraform/types";

interface Props {
  scene: Scene;
  actions: Map<string, Action>;
  view: View;
  size: { width: number; height: number };
  palette: Palette;
  dark: boolean;
  onCenter: (x: number, y: number) => void;
}

/** All of it, small, with what is on screen framed. A click goes there. */
export function Minimap({ scene, actions, view, size, palette: p, dark, onCenter }: Props) {
  const click = (e: MouseEvent<SVGSVGElement>) => {
    const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
    onCenter(at.x, at.y);
  };
  return (
    <svg viewBox={viewBox(scene)} width={124} height={68} onClick={click} className="cursor-pointer" aria-hidden>
      {scene.groups.map((g) => <rect key={g.id} x={g.x} y={g.y} width={g.width} height={g.height} rx={14} fill={p.group} stroke={p.groupBorder} strokeWidth={6} />)}
      {scene.nodes.map((n) => <rect key={n.id} x={n.x} y={n.y} width={n.width} height={n.height} rx={14} fill={ACTION[actions.get(n.id) ?? "none"][dark ? "dark" : "light"][0]} fillOpacity={0.55} />)}
      <rect x={-view.x / view.z} y={-view.y / view.z} width={size.width / view.z} height={size.height / view.z} fill={p.accent} fillOpacity={0.06} stroke={p.accent} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
