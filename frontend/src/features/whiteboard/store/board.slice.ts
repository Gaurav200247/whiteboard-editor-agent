import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export type SaveState = "saved" | "saving" | "unsaved";

interface BoardState {
  name: string;
  saveState: SaveState;
  /** True once Excalidraw has mounted and its API is available to the tools. */
  ready: boolean;
}

const boardSlice = createSlice({
  name: "board",
  initialState: { name: "Untitled board", saveState: "saved", ready: false } as BoardState,
  reducers: {
    nameSet(state, action: PayloadAction<string>) {
      state.name = action.payload;
    },
    saveStateSet(state, action: PayloadAction<SaveState>) {
      state.saveState = action.payload;
    },
    readySet(state, action: PayloadAction<boolean>) {
      state.ready = action.payload;
    },
  },
});

export const { nameSet, saveStateSet, readySet } = boardSlice.actions;
export const boardReducer = boardSlice.reducer;
