import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Bell,
  Boxes,
  Bot,
  Brain,
  ChartColumn,
  Clock,
  Cloud,
  CloudUpload,
  Code,
  Cog,
  Container,
  Cpu,
  CreditCard,
  Database,
  FileText,
  Folder,
  GitBranch,
  Globe,
  HardDrive,
  Key,
  Laptop,
  Layers,
  Lock,
  Mail,
  Monitor,
  Network,
  Package,
  Rows3,
  Search,
  Server,
  Settings,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Table,
  Terminal,
  User,
  Users,
  Waypoints,
  Webhook,
  Workflow,
  Zap,
  type LucideProps,
} from "lucide-react";

/** Icons a node can carry, by the names an architecture diagram uses for them. Several names can share one glyph. */
const ICONS: Record<string, ComponentType<LucideProps>> = {
  server: Server,
  database: Database,
  cache: Layers,
  queue: Rows3,
  "load-balancer": Network,
  gateway: Waypoints,
  "event-bus": Share2,
  cdn: Globe,
  globe: Globe,
  cloud: Cloud,
  upload: CloudUpload,
  client: Laptop,
  laptop: Laptop,
  phone: Smartphone,
  monitor: Monitor,
  user: User,
  users: Users,
  cart: ShoppingCart,
  payment: CreditCard,
  package: Package,
  inventory: Package,
  chart: ChartColumn,
  analytics: ChartColumn,
  settings: Settings,
  worker: Cog,
  auth: ShieldCheck,
  lock: Lock,
  key: Key,
  mail: Mail,
  file: FileText,
  folder: Folder,
  code: Code,
  api: Webhook,
  notification: Bell,
  scheduler: Clock,
  search: Search,
  compute: Cpu,
  storage: HardDrive,
  workflow: Workflow,
  container: Container,
  microservice: Boxes,
  ai: Bot,
  brain: Brain,
  branch: GitBranch,
  terminal: Terminal,
  table: Table,
  bolt: Zap,
};

export const ICON_NAMES = Object.keys(ICONS);

export interface IconFile {
  id: string;
  dataURL: string;
  mimeType: "image/svg+xml";
  created: number;
}

/** An icon rendered as an SVG image in the given colour, ready to be stored as a board file. */
export function iconFile(name: string, color: string): IconFile {
  const Icon = ICONS[name];
  if (!Icon)
    throw new Error(
      `"${name}" is not an icon. Use one of: ${ICON_NAMES.join(", ")}.`,
    );
  const svg = renderToStaticMarkup(
    createElement(Icon, { size: 96, color, strokeWidth: 1.6 }),
  );
  return {
    // One file per icon and colour, however many nodes use it.
    id: `icon-${name}-${color.replace("#", "")}`,
    dataURL: `data:image/svg+xml;base64,${btoa(svg)}`,
    mimeType: "image/svg+xml",
    created: Date.now(),
  };
}
