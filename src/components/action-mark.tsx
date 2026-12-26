import { ACTION, CURRENT } from "@/domain/diagram/actions";
import type { Action } from "@/domain/terraform/types";
import { cn } from "@/lib/utils";

/** Whole class names, so that Tailwind finds them. */
export const ACTION_TEXT: Record<Action, string> = {
  create: "text-create", update: "text-update", replace: "text-replace", delete: "text-delete", read: "text-read", none: "text-none",
};
const WASH: Record<Action, string> = {
  create: "bg-create-wash", update: "bg-update-wash", replace: "bg-replace-wash", delete: "bg-delete-wash", read: "bg-read-wash", none: "bg-none-wash",
};

/** A sign as well as a colour, for those who cannot tell the colours apart. */
const Sign = ({ path }: { path: string }) => (
  <svg viewBox="-6 -6 12 12" className="size-3 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={path} /></svg>
);

export const ActionMark = ({ action }: { action: Action }) => (
  <span className={cn("inline-flex size-[19px] shrink-0 items-center justify-center rounded-[5px]", WASH[action], ACTION_TEXT[action])} title={ACTION[action].label}>
    <Sign path={ACTION[action].sign} />
  </span>
);

export function ActionPill({ action, kind }: { action: Action; kind: "plan" | "state" }) {
  const { label, sign } = kind === "state" ? CURRENT : ACTION[action];
  return (
    <span className={cn("inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-[5px] px-1.5 text-xs font-semibold", WASH[action], ACTION_TEXT[action])}>
      <Sign path={sign} /> {label}
    </span>
  );
}
