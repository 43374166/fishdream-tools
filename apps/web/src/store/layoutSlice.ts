import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export type LayoutType = 'side' | 'top' | 'mix' | 'top-mix';
const isMobile = window.innerWidth < 768;

export interface LayoutState {
  mode: LayoutType;
}

const STORAGE_KEY = 'layoutMode';

const getInitialMode = (): LayoutType => {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'side' || saved === 'top' || saved === 'mix' || saved === 'top-mix') {
    return saved;
  }
  return isMobile ? 'top' : 'side';
};

const initialState: LayoutState = {
  mode: getInitialMode(),
};

const layoutSlice = createSlice({
  name: 'layout',
  initialState,
  reducers: {
    setLayoutMode(state, action: PayloadAction<LayoutType>) {
      state.mode = action.payload;
      localStorage.setItem(STORAGE_KEY, action.payload);
    },
  },
});

export const { setLayoutMode } = layoutSlice.actions;
export default layoutSlice.reducer;
