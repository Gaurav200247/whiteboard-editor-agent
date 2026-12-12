/**
 * The look of a wireframe: one accent over a calm set of neutrals, in the spirit of current app and web
 * design. Excalidraw has no shadows, gradients or blur, so depth comes from a light screen under white
 * cards with a hairline border. Every accent is checked for contrast against white text.
 */
export const ACCENTS = {
  indigo: { main: "#4F46E5", tint: "#EEF2FF", soft: "#E0E7FF", ink: "#3730A3" },
  blue: { main: "#1D4ED8", tint: "#EFF6FF", soft: "#DBEAFE", ink: "#1E3A8A" },
  green: { main: "#047857", tint: "#ECFDF5", soft: "#D1FAE5", ink: "#064E3B" },
  orange: { main: "#C2410C", tint: "#FFF7ED", soft: "#FFEDD5", ink: "#7C2D12" },
  pink: { main: "#BE185D", tint: "#FDF2F8", soft: "#FCE7F3", ink: "#831843" },
} as const;

export type AccentName = keyof typeof ACCENTS;
export const ACCENT_NAMES = Object.keys(ACCENTS) as AccentName[];

export const NEUTRAL = {
  screen: "#F8FAFC",
  surface: "#FFFFFF",
  border: "#E2E8F0",
  text: "#0F172A",
  body: "#334155",
  muted: "#64748B",
  subtle: "#94A3B8",
  chip: "#E8EDF3",
  track: "#CBD5E1",
  bezel: "#0F172A",
  window: "#E2E8F0",
} as const;

/** Rounded corners with a fixed radius. Excalidraw caps a radius at a quarter of the shorter side. */
export const radius = (r: number) => ({ type: 3 as const, value: r });

/** Text sizes: a clear step between a screen title, section text, body and small print. */
export const SIZE = {
  display: 36,
  title: 28,
  heading: 22,
  lead: 18,
  body: 16,
  small: 14,
  tiny: 12,
} as const;
