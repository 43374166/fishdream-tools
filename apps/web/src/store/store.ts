// store/store.ts
import { configureStore } from '@reduxjs/toolkit';
import markdownReducer, { MarkdownState } from "./markdownSlice";
import themeReducer, { ThemeState } from "./themeSlice";
import layoutReducer, { LayoutState } from "./layoutSlice";
import authReducer, { AuthState } from "./authSlice";
import dictReducer, { DictState } from "./modules/dictSlice";
import logoutModalReducer, { LogoutModalState } from "./logoutModalSlice";
import userReducer, { UserState } from "./userSlice";
import localeReducer, { LocaleState } from "./localeSlice";
import membershipReducer, { MembershipState } from "./membershipSlice";

// 定义根状态类型
export interface RootState {
  markdown: MarkdownState;
  theme: ThemeState;
  layout: LayoutState;
  auth: AuthState;
  dict: DictState;
  logoutModal: LogoutModalState;
  user: UserState;
  locale: LocaleState;
  membership: MembershipState;
}

export const store = configureStore({
  reducer: {
    markdown: markdownReducer,
    theme: themeReducer,
    layout: layoutReducer,
    auth: authReducer,
    dict: dictReducer,
    logoutModal: logoutModalReducer,
    user: userReducer,
    locale: localeReducer,
    membership: membershipReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false, // 因为 Monaco 编辑器不是可序列化的
    }),
});

// export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
