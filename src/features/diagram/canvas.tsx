"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download, Layers, Maximize, Minus, Network, Plus } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { useTween } from "@/components/diagram/use-tween";
import { useView } from "@/components/diagram/use-view";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { buildPicture, isSupporting, type Picture } from "@/domain/diagram/build";
import { layoutPicture } from "@/domain/diagram/layout";
import type { Scene } from "@/domain/layout/types";
import { PALETTES } from "@/domain/render/palette";
import { useFiltered, useSnapshot } from "@/hooks/use-resources";
import { download, toPng, toSvg } from "@/lib/export";
import { usePreview } from "@/stores/preview";
import { PreviewScene } from "./scene";

export function DiagramView() {
  const { snapshot } = useSnapshot();
  const { version, grouping, supporting, unchanged } = usePreview();
  const picture = useMemo(() => snapshot && buildPicture(snapshot, { grouping, supporting, unchanged }), [snapshot, grouping, supporting, unchanged]);
  const drawing = useQuery({
    queryKey: ["layout", version, grouping, supporting, unchanged],
    queryFn: async () => ({ picture: picture!, scene: await layoutPicture(picture!) }),
    enabled: !!picture,
    placeholderData: keepPreviousData,
    gcTime: 60_000,
  });
  const empty = picture && !picture.diagram.nodes.length && !picture.diagram.groups.length;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <Toolbar picture={picture} />
      {empty ? (
        <p className="m-auto max-w-sm p-6 text-center text-sm text-muted-foreground">
          {snapshot!.resources.length ? "Nothing to draw with these settings. Turn on unchanged or supporting resources above." : "There are no resources in this file."}
        </p>
      ) : drawing.data ? (
        <Canvas key={version} {...drawing.data} />
      ) : (
        <p className="m-auto text-sm text-muted-foreground">{drawing.error ? `This could not be drawn: ${drawing.error.message}` : "Drawing…"}</p>
      )}
    </div>
  );
}

function Toolbar({ picture }: { picture: Picture | null }) {
  const { grouping, supporting, unchanged, set } = usePreview();
  const { snapshot, resources } = useSnapshot();
  const modules = resources.some((r) => r.module);
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b px-4 py-2 text-sm">
      {modules && (
        <div role="group" aria-label="Group by" className="flex rounded-lg bg-muted p-0.5">
          {([["network", "Network", Network], ["module", "Module", Layers]] as const).map(([value, name, Icon]) => (
            <Button key={value} size="sm" variant="ghost" aria-pressed={grouping === value} className="aria-pressed:bg-background aria-pressed:shadow-sm dark:aria-pressed:bg-input" onClick={() => set({ grouping: value })}>
              <Icon /> {name}
            </Button>
          ))}
        </div>
      )}
      {snapshot?.kind === "plan" && resources.some((r) => r.action === "none") && (
        <label className="flex items-center gap-2"><Switch checked={unchanged} onCheckedChange={(v) => set({ unchanged: v })} /> Unchanged</label>
      )}
      {resources.some(isSupporting) && (
        <label className="flex items-center gap-2">
          <Switch checked={supporting} onCheckedChange={(v) => set({ supporting: v })} /> Supporting resources
          {!!picture?.hidden.total && (
            <span className="hidden text-muted-foreground sm:inline">
              {picture.hidden.total} hidden{picture.hidden.changed > 0 && <span className="font-medium text-foreground">, {picture.hidden.changed} with changes</span>}
            </span>
          )}
        </label>
      )}
    </div>
  );
}

function Canvas({ picture, scene: target }: { picture: Picture; scene: Scene }) {
  const [scene] = useTween(target);
  const { svg, view, fit, pan, zoom, reveal } = useView(target, 40);
  const dark = useTheme().resolvedTheme === "dark";
  const palette = PALETTES[dark ? "dark" : "light"];
  const { selected, select, only, query, name } = usePreview();
  const filtered = useFiltered();
  const focus = useMemo(() => (only.length || query ? new Set(filtered.map((r) => r.address)) : null), [only, query, filtered]);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    const box = selected && [...target.nodes, ...target.groups].find((n) => n.id === selected);
    if (box) reveal(box);
  }, [selected, target, reveal]);

  const nodeAt = (e: { target: EventTarget }) => (e.target as Element).closest("[data-node]")?.getAttribute("data-node") ?? null;
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button === 0) drag.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    // Only once it moves, or the click would no longer reach the node.
    if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, moved: true };
    pan(dx, dy);
  };
  const click = (e: MouseEvent) => {
    const moved = drag.current?.moved;
    drag.current = null;
    if (!moved) select(nodeAt(e));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") select(null);
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      select(nodeAt(e));
    }
  };

  const save = async (kind: "svg" | "png") => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const holder = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    // Drawn again, so that a selection or filter on screen is not in the picture.
    holder.innerHTML = renderToStaticMarkup(<PreviewScene scene={target} actions={picture.actions} palette={palette} dark={dark} />);
    const source = toSvg(holder as unknown as SVGGElement, target, palette.background);
    const file = `${name.replace(/\.[^.]+$/, "") || "preview"}.${kind}`;
    download(file, kind === "svg" ? new Blob([source], { type: "image/svg+xml" }) : await toPng(source, target));
  };

  return (
    <div className="relative min-h-0 flex-1">
      <svg
        ref={svg}
        data-canvas=""
        role="application"
        aria-label="Architecture diagram"
        className="absolute inset-0 size-full cursor-grab touch-none select-none active:cursor-grabbing"
        style={{ background: palette.background }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerCancel={() => (drag.current = null)}
        onClick={click}
        onKeyDown={key}
      >
        <defs>
          <pattern id="grid" width={24 * view.z} height={24 * view.z} x={view.x} y={view.y} patternUnits="userSpaceOnUse">
            <circle cx={1} cy={1} r={1} fill={palette.grid} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
          <PreviewScene scene={scene} actions={picture.actions} palette={palette} dark={dark} selected={selected} focus={focus} />
        </g>
      </svg>
      <div className="absolute right-4 bottom-4 flex items-center gap-0.5 rounded-xl border bg-background p-1 shadow-sm">
        <Button variant="ghost" size="icon" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}><Minus /></Button>
        <span className="w-11 text-center text-xs text-muted-foreground tabular-nums">{Math.round(view.z * 100)}%</span>
        <Button variant="ghost" size="icon" aria-label="Zoom in" onClick={() => zoom(1.25)}><Plus /></Button>
        <Button variant="ghost" size="icon" aria-label="Show everything" onClick={() => fit()}><Maximize /></Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Save as a picture"><Download /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top">
            <DropdownMenuItem onClick={() => void save("png")}>PNG</DropdownMenuItem>
            <DropdownMenuItem onClick={() => void save("svg")}>SVG</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
