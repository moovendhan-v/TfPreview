import type { ColumnDef } from "@tanstack/react-table";
import { ActionPill } from "@/components/action-mark";
import { ResourceIcon } from "@/components/resource-icon";
import { providerOf } from "@/domain/icons/providers";
import { ACTIONS, type Resource } from "@/domain/terraform/types";
import { isMinor } from "@/domain/terraform/values";

const changes = (r: Resource) => r.attributes.filter((a) => !isMinor(a));

export const columns: ColumnDef<Resource>[] = [
  {
    id: "action",
    header: "Action",
    accessorFn: (r) => ACTIONS.indexOf(r.action),
    cell: ({ row: { original: r } }) => <ActionPill action={r.action} kind="plan" />,
  },
  {
    id: "resource",
    header: "Resource",
    accessorKey: "address",
    cell: ({ row: { original: r } }) => (
      <span className="flex items-center gap-2.5"><ResourceIcon type={r.type} size={30} /> <span className="font-mono text-xs break-all">{r.address}</span></span>
    ),
  },
  {
    id: "changes",
    header: "Changed arguments",
    accessorFn: (r) => (r.action === "update" || r.action === "replace" ? changes(r).length : 0),
    cell: ({ row: { original: r } }) => {
      if (r.action !== "update" && r.action !== "replace") return null;
      // What forces a replacement matters most.
      const names = [...new Set(changes(r).sort((a, b) => Number(!!b.forces) - Number(!!a.forces)).map((a) => a.path.split(/[.[]/)[0]))];
      return <span className="text-muted-foreground">{names.slice(0, 3).join(", ")}{names.length > 3 && ` and ${names.length - 3} more`}</span>;
    },
  },
  { id: "provider", header: "Provider", accessorFn: (r) => providerOf(r.type).name, cell: (c) => <span className="whitespace-nowrap text-muted-foreground">{c.getValue<string>()}</span> },
  { id: "module", header: "Module", accessorFn: (r) => r.module ?? "", cell: ({ row: { original: r } }) => <span className="text-muted-foreground">{r.module?.replaceAll("module.", "") ?? "root"}</span> },
];
