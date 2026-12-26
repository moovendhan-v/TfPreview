"use client";

import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Database, FileText, Layers, LockKeyhole, Search } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { ActionMark } from "@/components/action-mark";
import { ResourceIcon } from "@/components/resource-icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ACTION } from "@/domain/diagram/actions";
import { typeName } from "@/domain/terraform/catalog";
import type { Action, Resource } from "@/domain/terraform/types";
import { useFiltered, useSnapshot } from "@/hooks/use-resources";
import { cn } from "@/lib/utils";
import { usePreview, type Mode } from "@/stores/preview";
import { columns } from "./columns";

const ORDER: Action[] = ["create", "update", "replace", "delete", "read", "none"];
const ROW = "flex h-9 w-full items-center gap-2.5 rounded-[7px] px-2.5 text-left text-[13px] outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-brand-wash aria-pressed:font-semibold aria-pressed:text-brand-ink";

function Summary() {
  const { snapshot, resources, counts } = useSnapshot();
  const { only, set } = usePreview();
  const plan = snapshot?.kind === "plan";
  const total = resources.filter((r) => r.mode === "managed" || r.action !== "none").length;
  return (
    <section className="border-b px-4 py-4">
      <h2 className="mb-3 text-sm font-semibold">{plan ? "Plan summary" : "State overview"}</h2>
      <button type="button" aria-pressed={!only} className={ROW} onClick={() => set({ only: null })}>
        <Layers className="size-[18px]" /> All resources <b className="ml-auto text-xs tabular-nums">{total}</b>
      </button>
      {plan && ORDER.filter((a) => counts[a]).map((a) => (
        <button key={a} type="button" aria-pressed={only === a} className={ROW} onClick={() => set({ only: only === a ? null : a })}>
          <ActionMark action={a} /> {ACTION[a].label} <b className="ml-auto text-xs tabular-nums">{counts[a]}</b>
        </button>
      ))}
      {!plan && (
        <dl className="mt-1 space-y-1.5 px-2.5 text-[13px] text-muted-foreground">
          <div className="flex justify-between"><dt>Types</dt><dd className="tabular-nums">{new Set(resources.filter((r) => r.mode === "managed").map((r) => r.type)).size}</dd></div>
          <div className="flex justify-between"><dt>Outputs</dt><dd className="tabular-nums">{snapshot?.outputs.length ?? 0}</dd></div>
        </dl>
      )}
    </section>
  );
}

const shortName = (r: Resource) => (r.key === undefined ? r.name : `${r.name}[${r.key}]`);

export function Sidebar() {
  const data = useFiltered();
  const { snapshot } = useSnapshot();
  const { mode, switchTo, selected, query, sidebar, set } = usePreview();
  // The React Compiler cannot see through these two libraries.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel(), getRowId: (r) => r.address });
  const rows = table.getRowModel().rows;
  const scroller = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const virtual = useVirtualizer({ count: rows.length, getScrollElement: () => scroller.current, estimateSize: () => 36, overscan: 10 });
  const index = useMemo(() => rows.findIndex((r) => r.id === selected), [rows, selected]);
  useEffect(() => {
    if (index >= 0) virtual.scrollToIndex(index);
  }, [index, virtual]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, [role=dialog], [role=menu]")) return;
      if (e.key === "Escape") set({ selected: null, sidebar: false });
      if (e.key !== "/") return;
      e.preventDefault();
      set({ sidebar: true });
      requestAnimationFrame(() => search.current?.focus());
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [set]);

  return (
    <aside className={cn("w-[270px] shrink-0 flex-col border-r bg-background lg:flex", sidebar ? "absolute inset-y-0 left-0 z-30 flex shadow-xl lg:static lg:shadow-none" : "hidden")}>
      <section className="border-b px-4 py-4">
        <Tabs value={mode} onValueChange={(v) => switchTo(v as Mode)}>
          <TabsList className="h-10! w-full p-1">
            <TabsTrigger value="plan" className="text-[13px]"><FileText /> Plan</TabsTrigger>
            <TabsTrigger value="state" className="text-[13px]"><Database /> State</TabsTrigger>
          </TabsList>
        </Tabs>
      </section>
      <Summary />
      <section className="px-4 pt-4 pb-2">
        <h2 className="mb-3 flex items-baseline justify-between text-sm font-semibold">Resources <span className="text-xs font-normal text-muted-foreground tabular-nums">{rows.length}</span></h2>
        <div className="relative">
          <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input ref={search} type="search" value={query} onChange={(e) => set({ query: e.target.value })} onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()} placeholder="Search resources" aria-label="Search resources" className="h-10 pr-9 pl-9 text-[13px]" />
          {!query && <kbd className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md border px-1.5 font-sans text-[11px] text-muted-foreground">/</kbd>}
        </div>
      </section>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-2.5 pb-3">
        {!rows.length && <p className="px-2 py-6 text-center text-sm text-muted-foreground">No resource matches.</p>}
        <ul className="relative" style={{ height: virtual.getTotalSize() }}>
          {virtual.getVirtualItems().map((item) => {
            const r = rows[item.index].original;
            return (
              <li key={r.address} className="absolute inset-x-0" style={{ top: item.start }}>
                <button type="button" title={r.address} aria-pressed={selected === r.address} onClick={() => set({ selected: selected === r.address ? null : r.address, sidebar: false })} className={ROW}>
                  <ResourceIcon type={r.type} size={21} />
                  <span className="min-w-0 flex-1 truncate">
                    {shortName(r)} <span className="text-xs font-normal text-muted-foreground">{typeName(r.type)}</span>
                  </span>
                  {snapshot?.kind === "plan" && <ActionMark action={r.action} />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="flex items-center gap-2.5 border-t px-5 py-3.5 text-xs text-muted-foreground"><LockKeyhole className="size-3.5" /> Local processing only</p>
    </aside>
  );
}
