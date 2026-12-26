import { ResourceTile } from "@/components/diagram/node-icon";

export const ResourceIcon = ({ type, size = 24 }: { type: string; size?: number }) => (
  <svg width={size} height={size} className="shrink-0" aria-hidden>
    <ResourceTile type={type} x={0} y={0} size={size} />
  </svg>
);
