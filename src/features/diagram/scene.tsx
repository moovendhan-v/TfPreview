import { NodeIcon, CardIcon } from "@/components/diagram/node-icon";
import { ACTION, type ActionStyle } from "@/domain/diagram/actions";
import { actionLine } from "@/domain/diagram/layout";
import { groupHeader, textBlock, textWidth, TILE } from "@/domain/layout/size";
import type { Point, Scene, SceneNode } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";
import { tint } from "@/domain/render/palette";
import { roundedPath } from "@/domain/render/path";
import type { Action } from "@/domain/terraform/types";

const FONT = "ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif";

/** The sign of each action, drawn around 0,0. */
const SIGN: Partial<Record<Action, string>> = {
  create: "M -4.5 0 H 4.5 M 0 -4.5 V 4.5",
  delete: "M -4.5 0 H 4.5",
  update: "M -4.8 1.2 C -3 -2.8 -1.2 -2.8 0 0 S 3 2.8 4.8 -1.2",
  replace: "M -4.6 -1.2 A 4.8 4.8 0 0 1 4 -2.6 M 4.6 -5.2 V -2.2 H 1.6 M 4.6 1.2 A 4.8 4.8 0 0 1 -4 2.6 M -4.6 5.2 V 2.2 H -1.6",
  read: "M -4.5 0 H 4.5 M 1.5 -3 L 4.5 0 L 1.5 3",
};

function Sign({ action, at, color, p }: { action: Action; at: Point; color: string; p: Palette }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      <circle r={11} fill={color} stroke={p.background} strokeWidth={2.5} />
      <path d={SIGN[action]} fill="none" stroke={p.background} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

function Node({ n, action, color, faded, quiet, selected, p }: { n: SceneNode; action: Action; color: string; faded: boolean; quiet: boolean; selected: boolean; p: Palette }) {
  const tile = n.tile!;
  const [x, y] = [n.x + tile.x, n.y + tile.y];
  const text = textBlock(n);
  const marked = action !== "none";
  const [tx, ty] = tile.side ? [x + TILE + (marked ? 18 : 10), n.y + (n.height - text.height) / 2] : [x + TILE / 2, y + TILE + (marked ? 11 : 8)];
  return (
    <g data-node={n.id} opacity={faded ? 0.2 : quiet ? 0.5 : 1} className="cursor-pointer outline-none" role="button" tabIndex={0} aria-label={`${n.id}, ${ACTION[action].label}`}>
      <rect x={n.x} y={n.y} width={n.width} height={n.height} fill="transparent" />
      {marked && <rect x={x - 7} y={y - 7} width={TILE + 14} height={TILE + 14} rx={16} fill={color} fillOpacity={0.12} />}
      <g opacity={action === "delete" ? 0.55 : 1}><CardIcon name={n.icon!} x={x} y={y} palette={p} /></g>
      {marked && <rect x={x - 5} y={y - 5} width={TILE + 10} height={TILE + 10} rx={14} fill="none" stroke={color} strokeWidth={2.5} strokeDasharray={action === "delete" ? "6 5" : undefined} />}
      {selected && <rect x={x - 11} y={y - 11} width={TILE + 22} height={TILE + 22} rx={19} fill="none" stroke={p.accent} strokeWidth={2.5} />}
      {marked && <Sign action={action} at={{ x: x + TILE + 3, y: y - 3 }} color={color} p={p} />}
      {text.lines.map((l, i) => {
        const last = marked && i === text.lines.length - 1 && l.text === actionLine(action);
        return <text key={i} x={tx} y={ty + l.y} textAnchor={tile.side ? undefined : "middle"} fontSize={l.size} fontWeight={l.bold ? 700 : last ? 600 : 400} fill={last ? color : l.bold ? p.text : p.muted}>{l.text}</text>;
      })}
    </g>
  );
}

const arrow = (color: string) => `arrow-${color.slice(1)}`;

export interface SceneProps {
  scene: Scene;
  actions: Map<string, Action>;
  palette: Palette;
  dark: boolean;
  selected?: string | null;
  /** Everything else steps back. */
  focus?: Set<string> | null;
}

/** The drawing, as SVG children. Colours are literal so that it exports as it is. */
export function PreviewScene({ scene, actions, palette: p, dark, selected, focus }: SceneProps) {
  const colorOf = (action: Action) => ACTION[action][dark ? "dark" : ("light" satisfies keyof ActionStyle)];
  const faded = (id: string) => !!focus && !focus.has(id);
  /** In a plan, what stays as it is steps back. */
  const changes = [...actions.values()].some((a) => a !== "none");
  const near = (e: { from: string; to: string }) => selected === e.from || selected === e.to;
  const edges = scene.edges.map((e) => ({ e, color: near(e) ? p.accent : p.edge, off: faded(e.from) || faded(e.to) || (!!selected && !near(e)) }));
  return (
    <g fontFamily={FONT}>
      <defs>
        {[p.edge, p.accent].map((c) => (
          <marker key={c} id={arrow(c)} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill={c} />
          </marker>
        ))}
      </defs>
      {scene.groups.map((g) => {
        const action = actions.get(g.id) ?? "none";
        const color = action === "none" ? undefined : colorOf(action);
        return <rect key={g.id} x={g.x} y={g.y} width={g.width} height={g.height} rx={12} fill={tint(color, p.background, 0.05) ?? p.group} stroke={selected === g.id ? p.accent : (color ?? p.border)} strokeWidth={selected === g.id || color ? 2 : 1.2} strokeDasharray={action === "delete" ? "7 6" : undefined} />;
      })}
      {edges.map(({ e, color, off }, i) => (
        <path key={i} d={roundedPath(e.points)} fill="none" stroke={color} strokeWidth={near(e) ? 2.2 : 1.5} strokeDasharray={e.dashed ? "5 5" : undefined} opacity={off ? 0.15 : 1} markerEnd={`url(#${arrow(color)})`} />
      ))}
      {scene.groups.map((g) => {
        const action = actions.get(g.id) ?? "none";
        return (
          <g key={g.id} {...(actions.has(g.id) && { "data-node": g.id, className: "cursor-pointer" })} opacity={faded(g.id) && actions.has(g.id) ? 0.6 : 1}>
            <rect x={g.x + 9} y={g.y + 8} width={groupHeader(g)} height={28} rx={6} fill="transparent" />
            {g.icon && <NodeIcon name={g.icon} x={g.x + 16} y={g.y + 12} size={20} color={p.muted} />}
            <text x={g.x + (g.icon ? 43 : 18)} y={g.y + 27} fontSize={14} fontWeight={600} fill={p.text}>{g.label}</text>
            {action !== "none" && <Sign action={action} at={{ x: g.x + g.width - 4, y: g.y + 4 }} color={colorOf(action)} p={p} />}
          </g>
        );
      })}
      {scene.nodes.map((n) => {
        const action = actions.get(n.id) ?? "none";
        return <Node key={n.id} n={n} action={action} color={colorOf(action)} faded={faded(n.id)} quiet={changes && action === "none" && !focus && selected !== n.id} selected={selected === n.id} p={p} />;
      })}
      {edges.map(({ e, off }, i) => e.labelAt && e.label && (
        <g key={i} opacity={off ? 0.15 : 1}>
          <rect x={e.labelAt.x - textWidth(e.label, 12) / 2 - 5} y={e.labelAt.y - 9} width={textWidth(e.label, 12) + 10} height={18} rx={5} fill={p.background} />
          <text x={e.labelAt.x} y={e.labelAt.y + 4} textAnchor="middle" fontSize={12} fill={p.muted}>{e.label}</text>
        </g>
      ))}
    </g>
  );
}
