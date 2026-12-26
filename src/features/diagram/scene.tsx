import { ResourceTile } from "@/components/diagram/node-icon";
import { ACTION, labelOf } from "@/domain/diagram/actions";
import { CARD, cardText, textWidth } from "@/domain/layout/size";
import type { Scene, SceneNode } from "@/domain/layout/types";
import type { Palette } from "@/domain/render/palette";
import { roundedPath } from "@/domain/render/path";
import type { Action } from "@/domain/terraform/types";

const FONT = "ui-sans-serif, system-ui, -apple-system, Segoe UI, Arial, sans-serif";
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

export interface SceneProps {
  scene: Scene;
  actions: Map<string, Action>;
  kind: "plan" | "state";
  palette: Palette;
  dark: boolean;
  selected?: string | null;
  /** Everything else steps back. */
  focus?: Set<string> | null;
  /** What each folded card stands for. */
  folds?: Map<string, string[]>;
}

function Pill({ x, y, action, kind, dark }: { x: number; y: number; action: Action; kind: "plan" | "state"; dark: boolean }) {
  const [ink, wash] = ACTION[action][dark ? "dark" : "light"];
  const { label, sign } = labelOf(action, kind);
  return (
    <g>
      <rect x={x} y={y} width={textWidth(label, 11) + 31} height={21} rx={5} fill={wash} />
      <path transform={`translate(${x + 12} ${y + 10.5}) scale(.95)`} d={sign} fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <text x={x + 22} y={y + 14.5} fontSize={11} fontWeight={600} fill={ink}>{label}</text>
    </g>
  );
}

function Card({ n, action, kind, faded, selected, count, p, dark }: { n: SceneNode; count?: number; action: Action; kind: "plan" | "state"; faded: boolean; selected: boolean; p: Palette; dark: boolean }) {
  const text = cardText(n, n.width);
  const [x, y] = [n.x + CARD.pad, n.y + CARD.pad + 4];
  return (
    <g data-node={n.id} opacity={faded ? 0.22 : 1} className="group cursor-pointer outline-none" role="button" tabIndex={0} aria-label={count ? `Open ${n.label}, ${count} resources, ${labelOf(action, kind).label}` : `${n.id}, ${labelOf(action, kind).label}`}>
      <title>{count ? "Click to open" : n.id}</title>
      {!!count && <rect x={n.x + 7} y={n.y + 7} width={n.width - 14} height={n.height} rx={12} fill={p.card} stroke={p.border} />}
      {selected && <rect x={n.x - 3} y={n.y - 3} width={n.width + 6} height={n.height + 6} rx={15} fill={p.accent} fillOpacity={0.16} />}
      <rect x={n.x} y={n.y + 2} width={n.width} height={n.height} rx={12} fill={p.shadow} fillOpacity={0.07} />
      <rect x={n.x} y={n.y} width={n.width} height={n.height} rx={12} fill={p.card} stroke={selected ? p.accent : p.border} strokeWidth={selected ? 1.6 : 1} strokeDasharray={action === "delete" && !selected ? "5 4" : undefined} className="group-hover:stroke-[#8257ea] group-focus-visible:stroke-[#8257ea]" />
      <ResourceTile type={n.icon!} x={x} y={y} size={CARD.tile} />
      <text x={x + CARD.tile + 10} y={y + 17} fontSize={15} fontWeight={700} fill={p.text}>{text.name}</text>
      <text x={x + CARD.tile + 10} y={y + 33} fontSize={10.5} fontFamily={MONO} fill={p.muted}>{text.type}</text>
      <Pill x={x} y={y + 53} action={action} kind={kind} dark={dark} />
    </g>
  );
}

const arrow = (color: string) => `arrow-${color.slice(1)}`;

/** The drawing, as SVG children. Colours are literal so that it exports as it is. */
export function PreviewScene({ scene, actions, kind, palette: p, dark, selected, focus, folds }: SceneProps) {
  const inkOf = (action: Action) => ACTION[action][dark ? "dark" : "light"][0];
  const faded = (id: string) => !!focus && !(folds?.get(id)?.some((x) => focus.has(x)) ?? focus.has(id));
  const near = (e: { from: string; to: string }) => selected === e.from || selected === e.to;
  const picked = !!selected && scene.edges.some(near);
  const edges = scene.edges.map((e) => ({ e, color: near(e) ? p.accent : p.edge, off: faded(e.from) || faded(e.to) || (picked && !near(e)) }));
  return (
    <g fontFamily={FONT}>
      <defs>
        {[p.edge, p.accent].map((c) => (
          <marker key={c} id={arrow(c)} viewBox="0 0 10 10" refX="12" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 .8 L 9 5 L 0 9.2 z" fill={c} />
          </marker>
        ))}
      </defs>
      {scene.groups.map((g) => {
        const action = actions.get(g.id) ?? "none";
        const own = actions.has(g.id);
        const changed = action !== "none" && action !== "read";
        return (
          <g key={g.id}>
            <rect x={g.x} y={g.y} width={g.width} height={g.height} rx={14} fill={p.group} stroke={selected === g.id ? p.accent : changed ? inkOf(action) : p.groupBorder} strokeWidth={selected === g.id || changed ? 1.8 : 1.2} strokeDasharray={action === "delete" ? "7 6" : undefined} />
            <g {...(own && { "data-node": g.id, className: "cursor-pointer outline-none", role: "button", tabIndex: 0, "aria-label": g.id })}>
              <rect x={g.x + 8} y={g.y + 8} width={g.width - 16} height={34} fill="transparent" />
              {g.icon && <ResourceTile type={g.icon} x={g.x + 16} y={g.y + 14} size={22} />}
              <text x={g.x + (g.icon ? 46 : 18)} y={g.y + 30} fontSize={13} fontWeight={600} fill={p.text}>{g.label}</text>
              {changed && <Pill x={g.x + g.width - textWidth(ACTION[action].label, 11) - 44} y={g.y + 14} action={action} kind={kind} dark={dark} />}
            </g>
          </g>
        );
      })}
      {edges.map(({ e, color, off }, i) => (
        <path key={i} d={roundedPath(e.points, 12)} fill="none" stroke={color} strokeWidth={near(e) ? 2 : 1.6} strokeDasharray={e.dashed ? "5 5" : undefined} opacity={off ? 0.2 : 1} markerEnd={`url(#${arrow(color)})`} />
      ))}
      {scene.nodes.map((n) => <Card key={n.id} n={n} action={actions.get(n.id) ?? "none"} kind={kind} faded={faded(n.id)} selected={selected === n.id} count={folds?.get(n.id)?.length} p={p} dark={dark} />)}
      {edges.map(({ e, color, off }, i) => (
        <g key={i} opacity={off ? 0.2 : 1}>
          {[e.points[0], e.points.at(-1)!].map((at, k) => <circle key={k} cx={at.x} cy={at.y} r={4} fill={p.card} stroke={color} strokeWidth={1.5} />)}
          {e.labelAt && e.label && (
            <>
              <rect x={e.labelAt.x - textWidth(e.label, 11) / 2 - 5} y={e.labelAt.y - 9} width={textWidth(e.label, 11) + 10} height={18} rx={5} fill={p.background} />
              <text x={e.labelAt.x} y={e.labelAt.y + 4} textAnchor="middle" fontSize={11} fill={p.muted}>{e.label}</text>
            </>
          )}
        </g>
      ))}
    </g>
  );
}
