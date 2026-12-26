import type { AttributeChange } from "@/domain/terraform/types";
import { cn } from "@/lib/utils";

const Value = ({ text, tone, sign }: { text: string; tone: string; sign?: string }) => (
  <span className={cn("flex gap-2 rounded-md px-2 py-1 font-mono text-xs", tone)}>
    {sign && <span aria-hidden className="select-none">{sign}</span>}
    <span className="min-w-0 break-all whitespace-pre-wrap">{text}</span>
  </span>
);

/** Arguments with their old and new values. */
export function AttributeList({ attributes }: { attributes: AttributeChange[] }) {
  return (
    <dl className="space-y-3">
      {attributes.map((a) => (
        <div key={a.path}>
          <dt className="flex flex-wrap items-center gap-x-2 font-mono text-xs break-all text-muted-foreground">
            {a.path}
            {a.forces && <span className="font-sans font-medium text-replace">forces replacement</span>}
          </dt>
          <dd className="mt-1 space-y-0.5">
            {a.kind === "same" ? (
              <Value text={a.before ?? ""} tone="bg-muted" />
            ) : (
              <>
                {a.before !== undefined && <Value sign="−" text={a.before} tone="bg-delete-wash text-delete" />}
                {a.after !== undefined && <Value sign="+" text={a.after} tone="bg-create-wash text-create" />}
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
