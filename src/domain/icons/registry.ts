import {
  Activity, Archive, Bell, Box, Boxes, Container, Cpu, Database, FileText, GitBranch, Globe, HardDrive, KeyRound, Layers, ListOrdered, LockKeyhole, Mail,
  Network, Scale, Shield, Shuffle, Timer, User, Users, Workflow, Zap, type LucideIcon,
} from "lucide-react";
import cloud from "@/data/cloud-icons.generated.json";
import { ICONS } from "@/domain/terraform/catalog";
import { prefixOf, providerOf } from "./providers";

/** AWS, Azure, Google Cloud and Kubernetes icons, drawn in the vendor's colours. */
export const CLOUD: Record<string, { viewBox: string; body: string }> = cloud;

/** The first that fits a part of the type. For services without an icon of their own, and providers without a logo. */
const KINDS: [RegExp, LucideIcon][] = [
  [/secret|password|credential|token|api_key/, LockKeyhole],
  [/kms|key|cert|tls/, KeyRound],
  [/firewall|security|waf|acl|policy|guard|shield/, Shield],
  [/load_?balancer|_n?lb(_|$)|backend/, Scale],
  [/database|_db|sql|postgres|mongo|redis|cache|warehouse|table/, Database],
  [/queue|topic|stream|event|pubsub|kafka/, ListOrdered],
  [/bucket|object|storage/, Archive],
  [/volume|disk|file_system|filesystem|snapshot/, HardDrive],
  [/cluster|kubernetes|node_pool|k8s/, Boxes],
  [/container|registry|image/, Container],
  [/function|lambda|trigger/, Zap],
  [/pipeline|workflow|job|build|deploy/, Workflow],
  [/instance|server|machine|vm|droplet|compute|node/, Cpu],
  [/dns|domain|zone|record|cdn|gateway|route|endpoint/, Globe],
  [/network|vpc|vcn|subnet|vlan|peering|address|_ip/, Network],
  [/alarm|alert|notification|contact/, Bell],
  [/monitor|metric|dashboard|log|trace|synthetic/, Activity],
  [/group|team|role|membership/, Users],
  [/user|account|identity|principal/, User],
  [/repo|branch|project/, GitBranch],
  [/mail|smtp/, Mail],
  [/random/, Shuffle],
  [/time|schedule|cron/, Timer],
  [/file|template|document|config/, FileText],
  [/app|service|site|release/, Layers],
];

export type ResourceIcon =
  /** A drawing of the vendor that fills its square, or stands in it. */
  | { kind: "cloud"; name: string; full: boolean }
  | { kind: "logo"; path: string; color: string }
  | { kind: "general"; icon: LucideIcon; color: string };

export function resourceIcon(type: string): ResourceIcon {
  // What a folded card holds, which is no single resource.
  if (type === "module") return { kind: "general", icon: Layers, color: "#686c84" };
  const name = ICONS.find(([pattern]) => pattern.test(type))?.[1];
  if (name && CLOUD[name]) return { kind: "cloud", name, full: name.startsWith("aws-") };
  const provider = providerOf(type);
  if (provider.logo) return { kind: "logo", path: provider.logo.path, color: `#${provider.logo.hex}` };
  const rest = type.slice(prefixOf(type).length);
  return { kind: "general", icon: KINDS.find(([pattern]) => pattern.test(rest || type))?.[1] ?? Box, color: provider.color ?? "#686c84" };
}

/** Frames that are not resources themselves. */
export const MODULE_ICON = Layers;
