import { useEffect } from "react";
import { useAppSelector } from "../../../store/hooks";

/** Mirrors the stored theme onto <html> so the CSS tokens and Excalidraw's own dark mode follow it. */
export function useApplySettings() {
  const dark = useAppSelector((s) => s.ui.dark);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", dark);
    root.dataset.density = "comfortable";
    root.dataset.fontFamily = "sans";
    root.dataset.radius = "lg";
    root.dataset.accent = "marker";
    root.dataset.topbar = "true";
  }, [dark]);
}
