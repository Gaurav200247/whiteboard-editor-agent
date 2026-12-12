import type { SVGProps } from "react";
import { Frame, Highlighter, LayoutGrid, Link2, MousePointer2, Paintbrush, ScanSearch, Search, Shapes, Trash2, Unlink } from "lucide-react";

/**
 * Small inline glyph set for the agent shell, ported 1:1 from the
 * taste design's inline <symbol> defs (__taste/01-second-cursor.html).
 * Kept separate from the app's main icon set (components/icons.tsx)
 * because several of these (sigma, drop, esc, bots) have no clean
 * Lucide equivalent and are specific to this feature's visual language.
 */

type P = SVGProps<SVGSVGElement>;
const base = (props: P) => ({
  viewBox: "0 0 24 24",
  fill: "none" as const,
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  ...props,
});

export const AgentIcon = (p: P) => <Highlighter {...(p as object)} />;
export const BoardGridIcon = (p: P) => <LayoutGrid {...(p as object)} />;
export const FindIcon = (p: P) => <Search {...(p as object)} />;
export const ScanIcon = (p: P) => <ScanSearch {...(p as object)} />;
export const PointerIcon = (p: P) => <MousePointer2 {...(p as object)} />;
export const ShapesIcon = (p: P) => <Shapes {...(p as object)} />;
export const LinkIcon = (p: P) => <Link2 {...(p as object)} />;
export const UnlinkIcon = (p: P) => <Unlink {...(p as object)} />;
export const PaintIcon = (p: P) => <Paintbrush {...(p as object)} />;
export const FrameIcon = (p: P) => <Frame {...(p as object)} />;
export const TrashIcon = (p: P) => <Trash2 {...(p as object)} />;
export const CheckIcon = (p: P) => (
  <svg {...base({ strokeWidth: 3, ...p })}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
export const XIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);
export const ClockIcon = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);
export const CopyIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h10" />
  </svg>
);
export const ChevIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);
export const RightIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="m9 18 6-6-6-6" />
  </svg>
);
export const StopIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none" />
  </svg>
);
export const UpIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="m5 12 7-7 7 7M12 19V5" />
  </svg>
);
export const EyeIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
export const PenIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 20h9" />
    <path d="M16.4 3.6a2.1 2.1 0 0 1 3 3L7.4 18.6l-4 1 1-4Z" />
  </svg>
);
export const SigmaIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M18 7V5a1 1 0 0 0-1-1H6.5a.5.5 0 0 0-.4.8l4.5 6a2 2 0 0 1 0 2.4l-4.5 6a.5.5 0 0 0 .4.8H17a1 1 0 0 0 1-1v-2" />
  </svg>
);
export const DropIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z" />
  </svg>
);
export const ChartIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 3v16a2 2 0 0 0 2 2h16M18 17V9M13 17V5M8 17v-3" />
  </svg>
);
export const ListIcon = (p: P) => (
  <svg {...base(p)}>
    {/* Filled dots and a left-shifted body so it still reads centred at node size, where hairline dots vanish. */}
    <path d="M9 6h10M9 12h10M9 18h10" />
    <g fill="currentColor" stroke="none">
      <circle cx="4.5" cy="6" r="1.4" />
      <circle cx="4.5" cy="12" r="1.4" />
      <circle cx="4.5" cy="18" r="1.4" />
    </g>
  </svg>
);
export const AlignIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M17 6H7M21 12H3M17 18H7" />
  </svg>
);
export const UndoIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
);
export const RetryIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M21 12a9 9 0 1 1-9-9c2.5 0 4.8 1 6.5 2.7L21 8" />
    <path d="M21 3v5h-5" />
  </svg>
);
export const PlusIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
