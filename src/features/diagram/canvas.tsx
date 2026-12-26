"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download, Filter, FoldVertical, Maximize, Minus, Plus, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { useTween } from "@/components/diagram/use-tween";
import { useView } from "@/components/diagram/use-view";
import { Float, FloatButton } from "@/components/float";
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { buildPicture, isSupporting, type Grouping, type Picture } from "@/domain/diagram/build";
import { CROWDED, foldPicture, type Folded } from "@/domain/diagram/fold";
import { prefixOf } from "@/domain/icons/providers";
import { layoutGraph } from "@/domain/layout/graph";
import type { Scene } from "@/domain/layout/types";
import { PALETTES } from "@/domain/render/palette";
import { useFiltered, useSnapshot } from "@/hooks/use-resources";
import { download, toPng, toSvg } from "@/lib/export";
import { useFile, usePreview } from "@/stores/preview";
import { Minimap } from "./minimap";
import { PreviewScene } from "./scene";
import { cn } from "@/lib/utils";

export function DiagramView() {
  const { snapshot } = useSnapshot();
  const { version, grouping, supporting, unchanged, folding, opened, selected, set } = usePreview();
  const whole = useMemo(() => snapshot && buildPicture(snapshot, { grouping, supporting, unchanged }), [snapshot, grouping, supporting, unchanged]);
  const crowded = !!whole && whole.diagram.nodes.length > CROWDED;
  const folded = folding ?? crowded;
  const picture = useMemo<Picture & Partial<Folded> | null>(() => (whole && folded ? foldPicture(whole, snapshot!.resources, opened) : whole), [whole, folded, snapshot, opened]);
  // A resource chosen in the sidebar is brought out of the card that it is folded into.
  const holder = selected && picture?.inside?.get(selected);
  useEffect(() => {
    if (holder) set({ opened: new Set([...opened, holder]) });
  }, [holder, opened, set]);
  const drawing = useQuery({
    queryKey: ["layout", version, grouping, supporting, unchanged, folded, [...opened].join()],
    queryFn: async () => ({ version, picture: picture!, scene: await layoutGraph(picture!.diagram) }),
    enabled: !!picture,
    placeholderData: keepPreviousData,
    gcTime: 60_000,
  });
  const empty = picture && !picture.diagram.nodes.length && !picture.diagram.groups.length;
  const message = empty
    ? snapshot!.resources.length ? "Nothing here changes. Turn on unchanged resources under Options." : "There are no resources in this file."
    : drawing.error ? `This could not be drawn: ${drawing.error.message}` : !drawing.data || drawing.data.version !== version ? "Drawing…" : null;

  return (
    <div className="relative min-h-0 flex-1">
      {message ? <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-muted-foreground">{message}</p> : <Canvas key={version} {...drawing.data!} />}
      <Options picture={picture} crowded={crowded} folded={folded} />
    </div>
  );
}

/** Beside the views once there is room for so many more buttons between the side panels. Below them until then. */
const BESIDE = [
  "@2xl:top-5 @2xl:right-[132px] @2xl:left-auto",
  "@min-[760px]:top-5 @min-[760px]:right-[132px] @min-[760px]:left-auto",
  "@min-[910px]:top-5 @min-[910px]:right-[132px] @min-[910px]:left-auto",
  "@min-[1040px]:top-5 @min-[1040px]:right-[132px] @min-[1040px]:left-auto",
];

function Options({ picture, crowded, folded }: { picture: Picture | null; crowded: boolean; folded: boolean }) {
  const { grouping, supporting, unchanged, opened, set } = usePreview();
  const { snapshot, resources, counts } = useSnapshot();
  const mixed = snapshot?.kind === "plan" && counts.none > 0 && counts.none + counts.read < resources.length;
  const groupings: [Grouping, string][] = [["network", "Network"]];
  if (resources.some((r) => r.module)) groupings.push(["module", "Module"]);
  if (new Set(resources.map((r) => prefixOf(r.type))).size > 1) groupings.push(["provider", "Provider"]);
  const stay = (e: Event) => e.preventDefault();
  const missing = picture && !supporting ? picture.hidden.changed : 0;
  const again = folded && opened.size > 0;
  const filter = mixed && (crowded || !unchanged);
  return (
    <div className={cn("absolute top-[72px] left-5 flex gap-2", BESIDE[Number(missing > 0) + Number(again) + Number(filter)])}>
      {missing > 0 && (
        <Float className="border-replace/40">
          <FloatButton onClick={() => set({ supporting: true })} title="Policies, rules, attachments and other supporting resources are not drawn">
            <TriangleAlert className="text-replace" /> Show {missing} hidden {missing === 1 ? "change" : "changes"}
          </FloatButton>
        </Float>
      )}
      {again && <Float className="hidden @2xl:flex"><FloatButton onClick={() => set({ opened: new Set(), selected: null })}><FoldVertical /> Fold again</FloatButton></Float>}
      {filter && (
        <Float className="hidden @2xl:flex"><FloatButton aria-pressed={!unchanged} onClick={() => set({ unchanged: !unchanged })}><Filter /> Changes only</FloatButton></Float>
      )}
      <Float>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><FloatButton><SlidersHorizontal /> Options</FloatButton></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            {groupings.length > 1 && (
              <>
                <DropdownMenuLabel>Group by</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={grouping} onValueChange={(v) => set({ grouping: v as Grouping })}>
                  {groupings.map(([value, name]) => <DropdownMenuRadioItem key={value} value={value} onSelect={stay}>{name}</DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuLabel>Show</DropdownMenuLabel>
            {snapshot?.kind === "plan" && <DropdownMenuCheckboxItem checked={unchanged} onCheckedChange={(v) => set({ unchanged: v })} onSelect={stay}>Unchanged resources</DropdownMenuCheckboxItem>}
            <DropdownMenuCheckboxItem checked={folded} onCheckedChange={(v) => set({ folding: v, opened: new Set() })} onSelect={stay}>Fold what stays the same</DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem checked={supporting} disabled={!resources.some(isSupporting)} onCheckedChange={(v) => set({ supporting: v })} onSelect={stay}>
              Supporting resources{!!picture?.hidden.total && ` (${picture.hidden.total})`}
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Float>
    </div>
  );
}

function Canvas({ picture, scene: target }: { picture: Picture & Partial<Folded>; scene: Scene }) {
  const scene = useTween(target);
  const { svg, view, size, fit, pan, zoom, focus: goTo } = useView(target, 84);
  const dark = useTheme().resolvedTheme === "dark";
  const palette = PALETTES[dark ? "dark" : "light"];
  const { selected, only, query, opened, set } = usePreview();
  const file = useFile()!;
  const kind = file.snapshot.kind;
  const select = (id: string | null) => set(id && picture.folds?.has(id) ? { opened: new Set([...opened, id]), selected: null } : { selected: id });
  const filtered = useFiltered();
  const focus = useMemo(() => (only || query ? new Set(filtered.map((r) => r.address)) : null), [only, query, filtered]);
  const center = (x: number, y: number) => {
    const el = svg.current!;
    pan(el.clientWidth / 2 - x * view.z - view.x, el.clientHeight / 2 - y * view.z - view.y);
  };
  // Far away the dots would run into one grey.
  const step = 18 * view.z * 2 ** Math.max(0, Math.ceil(Math.log2(0.8 / view.z)));
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  useEffect(() => {
    const box = selected && [...target.nodes, ...target.groups].find((n) => n.id === selected);
    // Once the panel has opened and taken its width.
    if (!box) return;
    const frame = requestAnimationFrame(() => goTo(box));
    return () => cancelAnimationFrame(frame);
  }, [selected, target, goTo]);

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

  const save = async (format: "svg" | "png") => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const holder = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    // Drawn again, so that a selection or filter on screen is not in the picture.
    holder.innerHTML = renderToStaticMarkup(<PreviewScene scene={target} actions={picture.actions} kind={kind} palette={palette} dark={dark} folds={picture.folds} />);
    const source = toSvg(holder as unknown as SVGGElement, target, palette.background);
    const saveAs = `${file.name.replace(/\.[^.]+$/, "") || "preview"}.${format}`;
    download(saveAs, format === "svg" ? new Blob([source], { type: "image/svg+xml" }) : await toPng(source, target));
  };

  return (
    <div className="absolute inset-0">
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
          <pattern id="grid" width={step} height={step} x={view.x} y={view.y} patternUnits="userSpaceOnUse">
            <circle cx={1} cy={1} r={0.9} fill={palette.grid} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" />
        <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
          <PreviewScene scene={scene} actions={picture.actions} kind={kind} palette={palette} dark={dark} selected={selected} focus={focus} folds={picture.folds} />
        </g>
      </svg>
      <Float className="absolute top-5 right-5 hidden @lg:flex"><FloatButton onClick={() => fit()}><Maximize /> Fit view</FloatButton></Float>
      <Float className="absolute bottom-5 left-5">
        <FloatButton size="icon" aria-label="Zoom out" onClick={() => zoom(1 / 1.2)}><Minus /></FloatButton>
        <span className="w-11 text-center text-[13px] tabular-nums">{Math.round(view.z * 100)}%</span>
        <FloatButton size="icon" aria-label="Zoom in" onClick={() => zoom(1.2)}><Plus /></FloatButton>
        <FloatButton size="icon" aria-label="Show everything" className="@lg:hidden" onClick={() => fit()}><Maximize /></FloatButton>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><FloatButton size="icon" aria-label="Save as a picture"><Download /></FloatButton></DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="top">
            <DropdownMenuItem onClick={() => void save("png")}>PNG</DropdownMenuItem>
            <DropdownMenuItem onClick={() => void save("svg")}>SVG</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Float>
      <Float className="absolute right-5 bottom-5 hidden md:flex">
        <Minimap scene={target} actions={picture.actions} view={view} size={size} palette={palette} dark={dark} onCenter={center} />
      </Float>
    </div>
  );
}
