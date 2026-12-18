import React, { lazy } from "react";
import type { RouteObject } from "react-router-dom";
import withRoute from "./withRoute";

// 手动路由已接管的页面（目录路径段），自动路由跳过，避免路径冲突。
// 其余 pages 下的页面目录（含未来新增）自动生成路由：
//   src/pages/NewFeature/index.tsx  ->  /new-feature
const MANUAL_PAGES = [
  "Home",
  "Auth/Login",
  "InitHome",
  "Editor",
  "System/Upload",
  "System/File",
  "System/Dict",
  "System/Menu",
  "System/Dept",
  "System/Role",
  "System/User",
  "FactoryOrders",
  "Textile/Orders",
  "Textile/Machines",
  "Textile/Staff",
  "Gadgets/QrCode",
  "Gadgets/PasswordStrengthMeter",
  "Gadgets/Crypto",
  "Gadgets/CalculateDate",
  "Gadgets/BigScreenText",
  "Gadgets/CutoutGrid",
  "Gadgets/Jwt",
  "Gadgets/License",
  "Dashboard",
  "UserProfile",
  "ContractManagement",
  "WechatArticle",
  "PPTGenerator",
  "Feedback",
];

// Vite 静态收集所有页面入口：
// dev 模式下新增页面文件会通过 HMR 自动生效；build 时静态生成。
const pageModules = import.meta.glob("/src/pages/**/index.tsx");

// PascalCase / camelCase 转 kebab-case 路径段
const kebabCase = (segment: string) =>
  segment.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

/**
 * 自动路由：创建 src/pages/Xxx/index.tsx 即自动注册 /xxx 路由
 * （默认挂在主布局下，需登录；懒加载 + 进度条 + 错误边界由 withRoute 统一处理）
 */
export const autoRoutes: RouteObject[] = Object.entries(pageModules)
  .map(([filePath, loader]) => {
    const rel = filePath.replace(/^\/src\/pages\//, "").replace(/\/index\.tsx$/, "");

    // 手动接管 / 页面内部子模块目录不参与自动路由
    if (MANUAL_PAGES.includes(rel) || rel.includes("/modules/") || rel.includes("/components/")) {
      return null;
    }

    const routePath = rel.split("/").map(kebabCase).join("/");
    const Component = lazy(loader as () => Promise<{ default: React.ComponentType }>);

    return { path: routePath, element: withRoute(Component) };
  })
  .filter(Boolean) as RouteObject[];
