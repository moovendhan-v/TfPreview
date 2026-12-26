import { Eye, Minus, Pencil, Plus, RefreshCw, type LucideIcon } from "lucide-react";
import type { Action } from "@/domain/terraform/types";
import { cn } from "@/lib/utils";

export const ACTION_ICON: Record<Action, LucideIcon | null> = { create: Plus, update: Pencil, replace: RefreshCw, delete: Minus, read: Eye, none: null };

/** Whole class names, so that Tailwind finds them. */
export const ACTION_TEXT: Record<Action, string> = {
  create: "text-create", update: "text-update", replace: "text-replace", delete: "text-delete", read: "text-read", none: "text-muted-foreground",
};
const SOFT: Record<Action, string> = {
  create: "bg-create/12", update: "bg-update/12", replace: "bg-replace/12", delete: "bg-delete/12", read: "bg-read/12", none: "bg-muted",
};

/** A sign as well as a colour, for those who cannot tell the colours apart. */
export function ActionMark({ action, className }: { action: Action; className?: string }) {
  const Icon = ACTION_ICON[action];
  return (
    <span className={cn("inline-flex size-5 shrink-0 items-center justify-center rounded-md", SOFT[action], ACTION_TEXT[action], className)} aria-hidden>
      {Icon ? <Icon className="size-3" strokeWidth={2.75} /> : <span className="size-1.5 rounded-full bg-current opacity-50" />}
    </span>
  );
}
