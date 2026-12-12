import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export type LedgerMode = "open" | "collapsed";

interface UiState {
  dark: boolean;
  ledgerMode: LedgerMode;
  /** Whether the agent may add pictures (emotions, reactions) to designs. */
  imagesEnabled: boolean;
}

function getInitialDark(): boolean {
  try {
    const stored = localStorage.getItem("theme");
    if (stored) return stored === "dark";
  } catch {
    /* ignore */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

function getInitialLedgerMode(): LedgerMode {
  try {
    const stored = localStorage.getItem("ledgerMode");
    if (stored === "collapsed" || stored === "open") return stored;
  } catch {
    /* ignore */
  }
  return window.matchMedia?.("(max-width: 767px)").matches ? "collapsed" : "open";
}

function getInitialImages(): boolean {
  try {
    return localStorage.getItem("imagesEnabled") !== "false";
  } catch {
    return true;
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

const uiSlice = createSlice({
  name: "ui",
  initialState: { dark: getInitialDark(), ledgerMode: getInitialLedgerMode(), imagesEnabled: getInitialImages() } as UiState,
  reducers: {
    toggleDark(state) {
      state.dark = !state.dark;
      document.documentElement.classList.toggle("dark", state.dark);
      remember("theme", state.dark ? "dark" : "light");
    },
    setLedgerMode(state, action: PayloadAction<LedgerMode>) {
      state.ledgerMode = action.payload;
      remember("ledgerMode", state.ledgerMode);
    },
    toggleImages(state) {
      state.imagesEnabled = !state.imagesEnabled;
      remember("imagesEnabled", String(state.imagesEnabled));
    },
    toggleLedgerMode(state) {
      state.ledgerMode = state.ledgerMode === "open" ? "collapsed" : "open";
      remember("ledgerMode", state.ledgerMode);
    },
  },
});

export const { toggleDark, setLedgerMode, toggleLedgerMode, toggleImages } = uiSlice.actions;

export default uiSlice.reducer;
