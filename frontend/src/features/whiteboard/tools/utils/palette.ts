/** Colour names the agent may use, mirrored from the backend tool definitions (the two sides share no code). */
export const NAMED_COLORS: Record<string, string> = {
  red: "#e03131",
  orange: "#f08c00",
  yellow: "#ffec99",
  green: "#2f9e44",
  teal: "#0c8599",
  blue: "#1971c2",
  violet: "#6741d9",
  pink: "#c2255c",
  gray: "#868e96",
  black: "#1e1e1e",
  white: "#ffffff",
  transparent: "transparent",
};

const BY_HEX = new Map(
  Object.entries(NAMED_COLORS).map(([name, hex]) => [hex, name]),
);

/** A palette colour's name, or the value itself when it is not one. */
export function colorName(color: string): string {
  return BY_HEX.get(color.toLowerCase()) ?? color;
}
