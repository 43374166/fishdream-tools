import { createSlice, PayloadAction } from "@reduxjs/toolkit";

export type ThemeMode = "light" | "dark" | "system";
export type RadiusSize = "small" | "medium" | "large";

export interface ThemeState {
  theme: "light" | "dark"; // 实际生效的亮暗（兼容旧引用）
  mode: ThemeMode; // 用户选择的模式（含跟随系统）
  primaryColor: string; // 主题色
  borderRadius: RadiusSize; // 全局圆角
}

const initialState: ThemeState = {
  theme: "light",
  mode: "light",
  primaryColor: "#3370ff",
  borderRadius: "medium",
};

export const themeSlice = createSlice({
  name: "theme",
  initialState,
  reducers: {
    setTheme: (state, action: PayloadAction<"light" | "dark">) => {
      state.theme = action.payload;
    },
    setThemeMode: (state, action: PayloadAction<ThemeMode>) => {
      state.mode = action.payload;
    },
    setPrimaryColor: (state, action: PayloadAction<string>) => {
      state.primaryColor = action.payload;
    },
    setBorderRadius: (state, action: PayloadAction<RadiusSize>) => {
      state.borderRadius = action.payload;
    },
  },
});

export const { setTheme, setThemeMode, setPrimaryColor, setBorderRadius } = themeSlice.actions;
export default themeSlice.reducer;
