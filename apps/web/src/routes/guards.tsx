import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { RootState } from "@/store/store";
import { getToken } from "@/utils/storage";

/** 登录页路径（守卫内部跳转的统一出口） */
export const LOGIN_PATH = "/auth/login";

/**
 * 把「登录后要回到哪」规范化成一个安全的内站路径。
 *
 * 为什么要校验：`location.state.from` 会经 GuestOnly 的 `<Navigate to={from}>`
 * 直接送进路由。一旦它是空串 / 非字符串 / 外站地址 / 就是登录页本身，
 * 就会产生「跳过去又被弹回来」的来回横跳（表现就是登录页疯狂闪烁）。
 * 这些脏值一个都不能进路由，统一回落到首页。
 */
export const safeFrom = (from: unknown): string => {
  if (typeof from !== "string") return "/";
  const path = from.trim();
  if (!path.startsWith("/")) return "/"; // 只接受站内绝对路径
  if (path.startsWith("//")) return "/"; // 协议相对地址（//evil.com）
  if (path === LOGIN_PATH || path.startsWith(LOGIN_PATH + "?")) return "/"; // 自己跳自己
  return path;
};

/**
 * 判断当前是否真的处于登录态。
 *
 * 同时看 Redux 和 localStorage，两者必须一致：
 *   - 只看 Redux：store 是模块级快照（页面加载时读一次 localStorage），
 *     在其它标签页退出登录 / token 被外部清掉时会失真；
 *   - 只看 localStorage：Redux 已经登出但存储还在时（守卫与状态不同步）会误判。
 *
 * 这个不一致正是「无 token 却停在首页 / 登录页被弹回首页」的根源，
 * 所以两个守卫都走这一个判断，且**以「有 token 且 store 认为已登录」为准**。
 */
const useAuthed = (): boolean => {
  const { isLogin, token } = useSelector((state: RootState) => state.auth);
  return isLogin && Boolean(token) && Boolean(getToken());
};

/** 登录守卫：未登录跳转登录页，并记录来源地址，登录成功后跳回 */
export const RequireAuth: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const authed = useAuthed();
  const location = useLocation();

  if (!authed) {
    return (
      <Navigate
        to={LOGIN_PATH}
        state={{ from: location.pathname + location.search }}
        replace
      />
    );
  }

  return <>{children}</>;
};

/**
 * 游客守卫：仅未登录可访问（登录页）。
 * 已登录访问时跳回来源地址（登录成功后由这里统一跳转），无来源则回首页。
 *
 * ⚠️ 这里以 useAuthed() 为准，而不是 state.auth.isLogin：
 * 屏幕上已经是登录页时，只要 isLogin 有一瞬间为真，就会立刻把用户弹回首页 ——
 * 用户看到的就是登录页闪一下消失。用「token + 状态」双重确认后，
 * 只有确实持有令牌时才跳走。
 */
export const GuestOnly: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const authed = useAuthed();
  const location = useLocation();

  if (authed) {
    return <Navigate to={safeFrom((location.state as { from?: string } | null)?.from)} replace />;
  }

  return <>{children}</>;
};
