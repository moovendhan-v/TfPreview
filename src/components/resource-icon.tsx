import { NodeIcon } from "@/components/diagram/node-icon";
import { iconOf } from "@/domain/terraform/catalog";

export const ResourceIcon = ({ type, size = 24 }: { type: string; size?: number }) => (
  <svg width={size} height={size} className="shrink-0 rounded-[5px] text-muted-foreground" aria-hidden>
    <NodeIcon name={iconOf(type)} x={0} y={0} size={size} color="currentColor" />
  </svg>
);
