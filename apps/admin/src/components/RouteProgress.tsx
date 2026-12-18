import React, { useEffect } from "react";
import { useLocation } from "react-router-dom";
import NProgress from "nprogress";
import "nprogress/nprogress.css";

// 配置 NProgress：与 Soybean Admin 一致的顶部进度条体验
NProgress.configure({
  showSpinner: false,
  speed: 200,
  trickleSpeed: 200,
});

// 让进度条跟随应用主题色（Semi 主色），否则是 nprogress 默认蓝
if (typeof document !== "undefined") {
  const style = document.createElement("style");
  style.textContent = `
    #nprogress .bar {
      background: var(--semi-color-primary, #29d) !important;
    }
    #nprogress .peg {
      box-shadow: 0 0 10px var(--semi-color-primary, #29d), 0 0 5px var(--semi-color-primary, #29d) !important;
    }
  `;
  document.head.appendChild(style);
}

// 模块级状态：start 与 done 由不同组件触发，共享进行中标记
let active = false;
let lastDoneAt = 0;

/**
 * 路由切换时启动进度条。
 * 幂等：懒加载未完成期间连续切换路由，沿用现有进度，不重复 start。
 * lastDoneAt 防抖：StrictMode 下 effect 会重复执行，刚收尾完几毫秒内
 * 到来的 start 直接忽略，避免开发环境刷新时进度条闪两次。
 */
export function startRouteProgress() {
  if (Date.now() - lastDoneAt < 50) return;
  active = true;
  NProgress.start();
}

/** 页面渲染完成后收尾进度条（幂等，重复调用安全） */
export function doneRouteProgress() {
  if (!active) return;
  active = false;
  lastDoneAt = Date.now();
  NProgress.done(true);
}

/**
 * 顶层路由进度组件：挂在 Router 内监听路由变化，统一触发 start。
 * done 由各页面的 <RouteDone /> 在页面真正渲染完成后触发。
 */
export const RouteProgress: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    startRouteProgress();
  }, [location.pathname]);

  return null;
};

/**
 * 页面渲染完成标记：
 * 关键点——effect 依赖 location.pathname，而不是只在挂载时执行一次。
 * 布局内页面切换时 React 会复用同一个 <RouteDone /> 实例（同类型同位置，
 * 不重挂载），只有依赖路由变化重跑 effect，才能保证每次切换都触发 done。
 */
export const RouteDone: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    doneRouteProgress();
  }, [location.pathname]);

  return null;
};
