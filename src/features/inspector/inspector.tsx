"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { ActionMark, ACTION_TEXT } from "@/components/action-mark";
import { AttributeList } from "@/components/attribute-list";
import { ResourceIcon } from "@/components/resource-icon";
import { Button } from "@/components/ui/button";
import type { Resource } from "@/domain/terraform/types";
import { isMinor } from "@/domain/terraform/values";
import { useSnapshot } from "@/hooks/use-resources";
import { cn } from "@/lib/utils";
import { usePreview } from "@/stores/preview";

function sentence(r: Resource): string {
  switch (r.action) {
    case "create": return "Will be created";
    case "update": return "Will be updated in place";
    case "delete": return "Will be destroyed";
    case "read": return "Will be read during apply";
    case "replace": return r.createFirst ? "Will be replaced: the new one is created first, then the old one is destroyed" : "Will be replaced: the old one is destroyed first, then a new one is created";
    default: return r.imported ? "Will be imported" : "No changes";
  }
}

function Links({ title, items }: { title: string; items: string[] }) {
  const { byAddress, snapshot } = useSnapshot();
  const select = usePreview((s) => s.select);
  if (!items.length) return null;
  return (
    <section>
      <h3 className="mb-1.5 text-sm font-medium">{title}</h3>
      <ul>
        {items.map((address) => {
          const r = byAddress.get(address)!;
          return (
            <li key={address}>
              <button type="button" onClick={() => select(address)} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-md px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
                <ResourceIcon type={r.type} size={18} />
                <span className="min-w-0 flex-1 truncate font-mono text-xs">{address}</span>
                {snapshot?.kind === "plan" && r.action !== "none" && <ActionMark action={r.action} />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Inspector() {
  const { selected, select } = usePreview();
  const { byAddress, resources, snapshot } = useSnapshot();
  const r = selected ? byAddress.get(selected) : undefined;
  if (!r) return null;
  const users = resources.filter((x) => x.refs.some((y) => y.to === r.address)).map((x) => x.address);
  return (
    <aside aria-label="Details" className="absolute inset-x-0 bottom-0 z-20 flex max-h-[65%] flex-col rounded-t-xl border-t bg-background shadow-lg md:static md:max-h-none md:w-[380px] md:shrink-0 md:rounded-none md:border-t-0 md:border-l md:shadow-none">
      <header className="flex items-start gap-3 border-b p-4">
        <ResourceIcon type={r.type} size={36} />
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold break-words">{r.name}{r.key !== undefined && `[${r.key}]`}</h2>
          <p className="font-mono text-xs break-all text-muted-foreground">{r.address}</p>
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close details" onClick={() => select(null)}><X /></Button>
      </header>
      <div key={r.address} className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
        {(snapshot?.kind === "plan" || r.tainted) && (
          <div className="space-y-1 text-sm">
            {snapshot?.kind === "plan" && <p className={cn("flex items-start gap-2 font-medium", ACTION_TEXT[r.action])}><ActionMark action={r.action} /> {sentence(r)}</p>}
            {r.reason && <p className="text-muted-foreground">{r.reason}</p>}
            {r.movedFrom && <p className="text-muted-foreground">Moved from <span className="font-mono text-xs break-all">{r.movedFrom}</span></p>}
            {r.tainted && snapshot?.kind === "state" && <p className="font-medium text-replace">Tainted: the next apply will replace it.</p>}
            {snapshot?.drift.includes(r.address) && <p className="text-update">It was changed outside of Terraform.</p>}
          </div>
        )}
        <Attributes r={r} />
        <Links title="Depends on" items={[...new Set(r.refs.map((x) => x.to))]} />
        <Links title="Used by" items={users} />
        {r.provider && <p className="text-xs text-muted-foreground">Provider {r.provider}</p>}
      </div>
    </aside>
  );
}

function Attributes({ r }: { r: Resource }) {
  const [all, setAll] = useState(false);
  const still = r.action === "none" || r.action === "read";
  const main = still ? r.attributes : r.attributes.filter((a) => !isMinor(a)).sort((a, b) => Number(!!b.forces) - Number(!!a.forces));
  const rest = r.attributes.filter((a) => !main.includes(a));
  if (!r.attributes.length) return null;
  return (
    <section>
      <h3 className="mb-2.5 text-sm font-medium">{still ? "Arguments" : r.action === "create" ? "New arguments" : r.action === "delete" ? "What is lost" : "Changes"}</h3>
      <AttributeList attributes={all ? [...main, ...rest] : main} />
      {!!rest.length && (
        <Button variant="link" size="sm" className="mt-2 px-0" onClick={() => setAll(!all)}>
          {all ? "Show less" : `Show ${rest.length} more, unchanged or known after apply`}
        </Button>
      )}
    </section>
  );
}
