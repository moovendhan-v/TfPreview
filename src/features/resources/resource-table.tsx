"use client";

import { flexRender, getCoreRowModel, getSortedRowModel, useReactTable, type SortingState } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useRef, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useFiltered, useSnapshot } from "@/hooks/use-resources";
import { usePreview } from "@/stores/preview";
import { columns } from "./columns";

export function ResourceTable() {
  const data = useFiltered();
  const plan = useSnapshot().snapshot?.kind === "plan";
  const { selected, set } = usePreview();
  const select = (address: string) => set({ selected: address });
  const [sorting, setSorting] = useState<SortingState>([]);
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnVisibility: { action: plan, changes: plan } },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: (r) => r.address,
  });
  const rows = table.getRowModel().rows;
  const scroller = useRef<HTMLDivElement>(null);
  const virtual = useVirtualizer({ count: rows.length, getScrollElement: () => scroller.current, estimateSize: () => 47, overscan: 12, measureElement: (el) => el.getBoundingClientRect().height });
  const items = virtual.getVirtualItems();
  const above = items[0]?.start ?? 0;
  const below = virtual.getTotalSize() - (items.at(-1)?.end ?? 0);

  return (
    <div className="mx-5 mt-20 mb-5 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[10px] border bg-background">
      <div ref={scroller} className="min-h-0 flex-1 overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-background">
            <TableRow>
              {table.getHeaderGroups()[0].headers.map((h) => {
                const sorted = h.column.getIsSorted();
                return (
                  <TableHead key={h.id} aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}>
                    <button type="button" className="flex items-center gap-1 rounded-sm hover:text-foreground" onClick={h.column.getToggleSortingHandler()}>
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {sorted === "asc" ? <ArrowUp className="size-3.5" /> : sorted === "desc" ? <ArrowDown className="size-3.5" /> : null}
                    </button>
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {above > 0 && <tr style={{ height: above }} />}
            {items.map((item) => {
              const row = rows[item.index];
              return (
                <TableRow
                  key={row.id}
                  ref={virtual.measureElement}
                  data-index={item.index}
                  data-state={selected === row.id ? "selected" : undefined}
                  tabIndex={0}
                  className="cursor-pointer outline-none focus-visible:bg-muted"
                  onClick={() => select(row.id)}
                  onKeyDown={(e) => e.key === "Enter" && select(row.id)}
                >
                  {row.getVisibleCells().map((cell) => <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}
                </TableRow>
              );
            })}
            {below > 0 && <tr style={{ height: below }} />}
          </TableBody>
        </Table>
        {!rows.length && <p className="py-10 text-center text-sm text-muted-foreground">No resource matches.</p>}
      </div>
    </div>
  );
}
