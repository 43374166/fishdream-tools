import React, { lazy } from "react";
import { Navigate, type RouteObject } from "react-router-dom";
import MainLayout from "@/Layout";
import withRoute from "./withRoute";
import { GuestOnly, RequireAuth } from "./guards";
import { startRouteProgress } from "@/components/RouteProgress";
import { autoRoutes } from "./autoPages";

/**
 * 创建懒加载路由组件
 * @param importFn 导入函数
 * @param retries 重试次数
 * @param delay 重试延迟时间
 */
const createLazyRoute = (
  importFn: () => Promise<any>,
  retries = 3,
  delay = 1000
) => {
  return lazy(() => {
    // 在懒加载 import 真正发起（资源开始请求）的这一刻就触发进度条：
    // React Router 的导航由 startTransition 包裹，加载期间旧页面保留，
    // 若等到新页面提交渲染再 start，进度条就"晚到"了（服务器慢时尤其明显）。
    startRouteProgress();

    const attempt = async (attemptCount: number): Promise<any> => {
      try {
        return await importFn();
      } catch (error) {
        if (attemptCount < retries) {
          return new Promise((resolve) => {
            setTimeout(() => resolve(attempt(attemptCount + 1)), delay);
          });
        }
        throw error;
      }
    };
    return attempt(1);
  });
};

// 页面组件统一注册（页面名 -> 懒加载组件）
const pages = {
  InitHome: createLazyRoute(() => import("../pages/InitHome")),
  Home: createLazyRoute(() => import("../pages/Home")),
  Login: createLazyRoute(() => import("../pages/Auth/Login")),
  NotFound: createLazyRoute(() => import("../components/NotFound")),
  AIAdmin: createLazyRoute(() => import("../pages/Admin/AISettings")),
  AdminUsers: createLazyRoute(() => import("../pages/Admin/Users")),
  MailAdmin: createLazyRoute(() => import("../pages/Admin/Mail")),
  MembershipAdmin: createLazyRoute(() => import("../pages/Admin/Membership")),
  MembershipUsersAdmin: createLazyRoute(() => import("../pages/Admin/MembershipUsers")),
  QQLoginAdmin: createLazyRoute(() => import("../pages/Admin/QQLogin")),
  Editor: createLazyRoute(() => import("../pages/Editor")),
  UserProfile: createLazyRoute(() => import("@/pages/UserProfile")),
  Dict: createLazyRoute(() => import("@/pages/System/Dict")),
  Menu: createLazyRoute(() => import("@/pages/System/Menu")),
  Upload: createLazyRoute(() => import("@/pages/System/Upload")),
  File: createLazyRoute(() => import("@/pages/System/File")),
  Dept: createLazyRoute(() => import("@/pages/System/Dept")),
  Role: createLazyRoute(() => import("@/pages/System/Role")),
  User: createLazyRoute(() => import("@/pages/System/User")),
};

const routes: RouteObject[] = [
  // 公开落地页
  { path: "/home", element: withRoute(pages.InitHome) },

  // 登录页（仅未登录可访问，登录成功后由 GuestOnly 跳回来源地址）
  {
    path: "/auth/login",
    element: <GuestOnly>{withRoute(pages.Login)}</GuestOnly>,
  },

  // 主布局（需登录）
  {
    path: "/",
    element: (
      <RequireAuth>
        <MainLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Navigate to="/admin/ai" replace /> },
      { path: "admin/ai", element: withRoute(pages.AIAdmin) },
      { path: "admin/users", element: withRoute(pages.AdminUsers) },
      { path: "admin/mail", element: withRoute(pages.MailAdmin) },
      { path: "admin/membership", element: withRoute(pages.MembershipAdmin) },
      { path: "admin/membership/users", element: withRoute(pages.MembershipUsersAdmin) },
      { path: "admin/qq-login", element: withRoute(pages.QQLoginAdmin) },
      { path: "dict", element: withRoute(pages.Dict) },
      { path: "upload", element: withRoute(pages.Upload) },
      { path: "menu", element: withRoute(pages.Menu) },
      { path: "user-profile", element: withRoute(pages.UserProfile) },

      // 系统管理
      { path: "system/dept", element: withRoute(pages.Dept) },
      { path: "system/role", element: withRoute(pages.Role) },
      { path: "system/user", element: withRoute(pages.User) },
      { path: "system/file", element: withRoute(pages.File) },

      // 自动路由：src/pages 下新增页面目录自动生效
      ...autoRoutes,
    ],
  },

  // 布局外页面（需登录）
  { path: "/editor", element: <RequireAuth>{withRoute(pages.Editor)}</RequireAuth> },

  // 文本展示页（公开分享页，加密 ID 访问）

  // 兜底 404
  { path: "*", element: withRoute(pages.NotFound) },
];

export default routes;
