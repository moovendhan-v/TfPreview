"use client";

import { TriangleAlert, X } from "lucide-react";
import { ActionMark, ACTION_TEXT } from "@/components/action-mark";
import { Button } from "@/components/ui/button";
import { ACTION } from "@/domain/diagram/actions";
import { ACTIONS } from "@/domain/terraform/types";
import { useSnapshot } from "@/hooks/use-resources";
import { cn } from "@/lib/utils";
import { usePreview } from "@/stores/preview";

const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** What happens, at a glance. Each count also filters the drawing and the lists. */
export function Summary() {
  const { snapshot, resources, counts } = useSnapshot();
  const { only, toggle } = usePreview();
  if (!snapshot) return null;
  const notes = [...snapshot.warnings, ...(snapshot.drift.length ? [`Changed outside of Terraform: ${snapshot.drift.slice(0, 4).join(", ")}${snapshot.drift.length > 4 ? ` and ${snapshot.drift.length - 4} more` : ""}`] : [])];
  const managed = resources.filter((r) => r.mode === "managed");
  const shown = ACTIONS.filter((a) => counts[a] > 0);
  const changes = shown.some((a) => a !== "none" && a !== "read");
  return (
    <div className="border-b">
      <div className="flex items-center gap-2 overflow-x-auto px-4 py-2.5 [&>*]:shrink-0">
        {snapshot.kind === "state" ? (
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{many(managed.length, "resource")}</span>
            {` of ${many(new Set(managed.map((r) => r.type)).size, "type")}`}
            {managed.some((r) => r.module) && ` in ${many(new Set(managed.map((r) => r.module ?? "")).size, "module")}`}
          </p>
        ) : (
          <>
            {!changes && <p className="mr-2 text-sm font-medium">No changes to resources</p>}
            {shown.map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={only.includes(a)}
                onClick={() => toggle(a)}
                className={cn(
                  "flex h-9 items-center gap-2 rounded-lg border px-2.5 text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:border-current aria-pressed:bg-muted",
                  ACTION_TEXT[a],
                )}
              >
                <ActionMark action={a} />
                <span className="font-semibold tabular-nums">{counts[a]}</span>
                <span className="text-foreground">{a === "none" ? ACTION[a].verb : `to ${ACTION[a].verb}`}</span>
              </button>
            ))}
            {only.length > 0 && <Button variant="ghost" size="sm" onClick={() => only.forEach(toggle)}><X /> Clear filter</Button>}
          </>
        )}
      </div>
      {notes.map((n) => (
        <p key={n} className="flex items-start gap-2 border-t bg-update/8 px-4 py-2 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-update" /> <span className="min-w-0 break-words">{n}</span>
        </p>
      ))}
    </div>
  );
}
