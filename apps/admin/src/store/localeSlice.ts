import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export type LocaleType = "zh-CN" | "en-US";

export interface LocaleState {
  locale: LocaleType;
}

const STORAGE_KEY = "locale";

const getInitialLocale = (): LocaleType => {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === "en-US" ? "en-US" : "zh-CN";
};

const initialState: LocaleState = {
  locale: getInitialLocale(),
};

const localeSlice = createSlice({
  name: "locale",
  initialState,
  reducers: {
    setLocale(state, action: PayloadAction<LocaleType>) {
      state.locale = action.payload;
      localStorage.setItem(STORAGE_KEY, action.payload);
    },
  },
});

export const { setLocale } = localeSlice.actions;
export default localeSlice.reducer;
