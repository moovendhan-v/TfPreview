"use client";

import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Search } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { ActionMark } from "@/components/action-mark";
import { ResourceIcon } from "@/components/resource-icon";
import { Input } from "@/components/ui/input";
import { typeName } from "@/domain/terraform/catalog";
import type { Resource } from "@/domain/terraform/types";
import { useFiltered, useSnapshot } from "@/hooks/use-resources";
import { cn } from "@/lib/utils";
import { usePreview } from "@/stores/preview";
import { columns } from "./columns";

export function SearchBox({ className }: { className?: string }) {
  const { query, set } = usePreview();
  return (
    <div className={cn("relative", className)}>
      <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" value={query} onChange={(e) => set({ query: e.target.value })} placeholder="Find a resource" aria-label="Find a resource" className="pl-8" />
    </div>
  );
}

const shortName = (r: Resource) => (r.key === undefined ? r.name : `${r.name}[${r.key}]`);

/** Every resource beside the drawing, so that nothing is missed because it is not drawn. */
export function Sidebar() {
  const data = useFiltered();
  const { snapshot } = useSnapshot();
  const { selected, select } = usePreview();
  // The React Compiler cannot see through these two libraries.
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel(), getRowId: (r) => r.address });
  const rows = table.getRowModel().rows;
  const scroller = useRef<HTMLDivElement>(null);
  const virtual = useVirtualizer({ count: rows.length, getScrollElement: () => scroller.current, estimateSize: () => 52, overscan: 8 });
  const index = useMemo(() => rows.findIndex((r) => r.id === selected), [rows, selected]);
  useEffect(() => {
    if (index >= 0) virtual.scrollToIndex(index);
  }, [index, virtual]);

  return (
    <aside className="hidden w-72 shrink-0 flex-col border-r lg:flex">
      <SearchBox className="m-3" />
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {!rows.length && <p className="px-2 py-6 text-center text-sm text-muted-foreground">No resource matches.</p>}
        <ul className="relative" style={{ height: virtual.getTotalSize() }}>
          {virtual.getVirtualItems().map((item) => {
            const r = rows[item.index].original;
            return (
              <li key={r.address} className="absolute inset-x-0 h-[52px]" style={{ top: item.start }}>
                <button
                  type="button"
                  title={r.address}
                  aria-pressed={selected === r.address}
                  onClick={() => select(selected === r.address ? null : r.address)}
                  className="flex h-12 w-full items-center gap-2.5 rounded-lg px-2 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-primary/10"
                >
                  <ResourceIcon type={r.type} size={26} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{shortName(r)}</span>
                    <span className="block truncate text-xs text-muted-foreground">{r.mode === "data" && "data · "}{typeName(r.type)}{r.module && ` · ${r.module.replaceAll("module.", "")}`}</span>
                  </span>
                  {snapshot?.kind === "plan" && <ActionMark action={r.action} />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
