import { useEffect } from "react";
import { useRoutes } from "react-router-dom";
import { LocaleProvider } from "@douyinfe/semi-ui";
import zh_CN from "@douyinfe/semi-ui/lib/es/locale/source/zh_CN";
import en_US from "@douyinfe/semi-ui/lib/es/locale/source/en_US";
import routes from "./routes/router";
import { useDispatch, useSelector } from "react-redux";
import { initTheme } from "./utils/theme";
import GlobalLogoutModal from "./components/Common/GlobalLogoutModal";
import { fetchUserProfile } from "@/store/userSlice";
import { logout } from "@/store/authSlice";
import { getToken } from "@/utils/storage";
import { clearUserMenuCache } from "@/Layout/useUserMenu";
import { RouteProgress } from "./components/RouteProgress";
import { RootState } from "@/store/store";
import React from "react";
import {
  clearMembershipStatus,
  refreshMembershipStatus,
} from "@/store/membershipSlice";

/**
 * 登录态看门狗（不渲染任何 UI）。
 *
 * 职责：让「localStorage 里的 token 是否存在」与「Redux 的 isLogin」始终一致，
 * 一旦发现不一致（token 没了），立刻 dispatch(logout) 把状态清干净 ——
 * 之后的跳转由路由守卫（RequireAuth）统一完成。
 *
 * 覆盖三个之前漏掉的场景：
 *   1. 别的标签页退出登录（storage 事件）；
 *   2. token 被外部脚本 / 调试工具删掉；
 *   3. 页面加载后 token 过期（拦截器收到 401 时也会走同一套清理）。
 *
 * 不做成「在守卫里读 localStorage」是刻意的：守卫只该消费状态，
 * 存储与状态的同步集中在这里，避免多个地方各判一次、判断口径还不一样。
 */
const AuthWatchdog: React.FC = () => {
  const dispatch = useDispatch();
  const { isLogin } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    const syncIfLoggedOut = () => {
      if (getToken()) return;
      // 已经登出就不要再 dispatch，避免每次 render 都产生新 state 造成循环
      if (isLogin) {
        clearUserMenuCache();
        dispatch(logout());
      }
    };

    // 跨标签页：另一个标签退出登录后会广播 storage 事件
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === "token") syncIfLoggedOut();
    };
    window.addEventListener("storage", onStorage);

    // 回到页面时（bfcache / 切标签）再核对一次，覆盖「休眠期间 token 被清掉」
    const onVisible = () => {
      if (document.visibilityState === "visible") syncIfLoggedOut();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [dispatch, isLogin]);

  return null;
};

function App() {
  const element = useRoutes(routes);
  const dispatch = useDispatch();
  const { isLogin } = useSelector((state: RootState) => state.auth);
  const locale = useSelector((state: RootState) => state.locale.locale);

  useEffect(() => {
    const cleanup = initTheme(dispatch);
    return cleanup;
  }, [dispatch]);

  // 在路由加载前获取用户信息
  useEffect(() => {
    const token = getToken();
    if (token && isLogin) {
      dispatch(fetchUserProfile() as any);
      dispatch(refreshMembershipStatus() as any);
    } else {
      dispatch(clearMembershipStatus());
    }
  }, [dispatch, isLogin]);

  return (
    <LocaleProvider locale={locale === "zh-CN" ? zh_CN : en_US}>
      <AuthWatchdog />
      <RouteProgress />
      {element}
      <GlobalLogoutModal />
    </LocaleProvider>
  )
}

export default App;
