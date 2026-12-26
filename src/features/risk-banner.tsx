import { OctagonAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { ActionMark } from "@/components/action-mark";
import { ResourceIcon } from "@/components/resource-icon";
import { dataAtRisk } from "@/domain/terraform/risk";
import type { Snapshot } from "@/domain/terraform/types";
import { usePreview } from "@/stores/preview";

const FEW = 4;

/** Above everything else, because it cannot be undone. */
export function RiskBanner({ snapshot }: { snapshot: Snapshot }) {
  const { selected, view, set } = usePreview();
  const [all, setAll] = useState(false);
  const risks = useMemo(() => dataAtRisk(snapshot), [snapshot]);
  if (!risks.length) return null;
  const one = risks.length === 1;
  return (
    <section aria-label="Data may be lost" className="flex items-start gap-2.5 border-b bg-delete-wash px-5 py-2.5 text-[13px]">
      <OctagonAlert className="mt-1 size-4 shrink-0 text-delete" />
      <div className="flex max-h-40 min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 overflow-y-auto p-0.5">
        <p className="mr-1"><b className="font-semibold text-delete">Data may be lost.</b> {one ? "This holds data and" : `These ${risks.length} hold data and`} will be destroyed or replaced:</p>
        {(all ? risks : risks.slice(0, FEW)).map(({ resource: r }) => (
          <button
            key={r.address}
            type="button"
            title={r.address}
            aria-pressed={selected === r.address}
            onClick={() => set({ selected: r.address, view: view === "outputs" ? "architecture" : view })}
            className="inline-flex max-w-64 items-center gap-1.5 rounded-md border bg-background py-1 pr-1 pl-1.5 font-medium outline-none hover:border-delete focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-delete"
          >
            <ResourceIcon type={r.type} size={16} />
            <span className="truncate">{r.key === undefined ? r.name : `${r.name}[${r.key}]`}</span>
            <ActionMark action={r.action} />
          </button>
        ))}
        {risks.length > FEW && <button type="button" onClick={() => setAll(!all)} className="rounded px-1 underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{all ? "Show less" : `and ${risks.length - FEW} more`}</button>}
      </div>
    </section>
  );
}
