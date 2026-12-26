import { useId } from "react";
import { CLOUD, resourceIcon } from "@/domain/icons/registry";

/** Dark on light colours such as yellow, white on all others. */
function onColor(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? "#1b1c26" : "#ffffff";
}

/** The icon of a resource type on a rounded square. */
export function ResourceTile({ type, x, y, size }: { type: string; x: number; y: number; size: number }) {
  const icon = resourceIcon(type);
  const clip = useId();
  const radius = size / 5;
  if (icon.kind === "cloud") {
    const { viewBox, body } = CLOUD[icon.name];
    const inner = icon.full ? size : size * 0.72;
    const at = (size - inner) / 2;
    // Markup comes from the icon packages at build time, never from a file that was opened.
    const drawing = <svg x={x + at} y={y + at} width={inner} height={inner} viewBox={viewBox} dangerouslySetInnerHTML={{ __html: body }} />;
    if (!icon.full) return <g><rect x={x} y={y} width={size} height={size} rx={radius} fill="#eef3fb" />{drawing}</g>;
    return (
      <g>
        <clipPath id={clip}><rect x={x} y={y} width={size} height={size} rx={radius} /></clipPath>
        <g clipPath={`url(#${clip})`}>{drawing}</g>
      </g>
    );
  }
  const ink = onColor(icon.color);
  const inner = size * (icon.kind === "logo" ? 0.6 : 0.62);
  const at = (size - inner) / 2;
  return (
    <g>
      <rect x={x} y={y} width={size} height={size} rx={radius} fill={icon.color} />
      {icon.kind === "logo" ? (
        <svg x={x + at} y={y + at} width={inner} height={inner} viewBox="0 0 24 24"><path d={icon.path} fill={ink} /></svg>
      ) : (
        <icon.icon x={x + at} y={y + at} width={inner} height={inner} color={ink} strokeWidth={1.9} />
      )}
    </g>
  );
}
