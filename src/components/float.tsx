import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Controls that float above the canvas. */
export const Float = ({ className, ...props }: ComponentProps<"div">) => (
  <div className={cn("flex items-center gap-0.5 rounded-[10px] border bg-background p-1 shadow-sm", className)} {...props} />
);

export const FloatButton = ({ className, ...props }: ComponentProps<typeof Button>) => (
  <Button variant="ghost" className={cn("text-[13px] aria-pressed:bg-brand-wash aria-pressed:font-semibold aria-pressed:text-brand-ink", className)} {...props} />
);
