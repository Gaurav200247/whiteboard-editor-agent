import { configureStore } from '@reduxjs/toolkit';
import uiReducer from '../features/settings/store/ui.slice';
import { boardReducer } from '../features/whiteboard/store/board.slice';

export const store = configureStore({
  reducer: {
    ui: uiReducer,
    board: boardReducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
