// src/store/dictSlice.ts
import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface DictState {
  dictData: Record<string, Api.System.DictData[]>;
}

const initialState: DictState = {
  dictData: {},
};

export const dictSlice = createSlice({
  name: 'dict',
  initialState,
  reducers: {
    setDict: (state, action: PayloadAction<{ key: string; dict: Api.System.DictData[] }>) => {
      state.dictData[action.payload.key] = action.payload.dict;
    },
    removeDict: (state, action: PayloadAction<string>) => {
      delete state.dictData[action.payload];
    },
    cleanDict: (state) => {
      state.dictData = {};
    },
  },
});

// Export actions
export const { setDict, removeDict, cleanDict } = dictSlice.actions;

// Selectors
export const selectDictData = (state: { dict: DictState }) => state.dict.dictData;

export default dictSlice.reducer;
