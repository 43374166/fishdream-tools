import React, { Suspense } from "react";
import type { ComponentType, LazyExoticComponent } from "react";
import { useLocation } from "react-router-dom";
import { Button, Spin, Typography } from "@douyinfe/semi-ui";
import RouteErrorBoundary from "./RouteErrorBoundary";
import { RouteDone } from "@/components/RouteProgress";
import { useI18n } from "@/utils/i18n";

const { Title } = Typography;

/** 页面加载中占位：避免布局外页面（如 /editor）懒加载期间白屏 */
const RouteLoadingFallback: React.FC = () => {
  const { t } = useI18n();
  return (
    <div className="route-loading">
      <Spin size="large">
        <span style={{ color: "var(--semi-color-text-2)" }}>{t("filePicker.loading")}</span>
      </Spin>
    </div>
  );
};

/** 页面加载失败兜底 UI（刷新页面以重新拉取失败的 chunk） */
const RouteErrorFallback: React.FC = () => {
  const { t } = useI18n();
  return (
    <>
      {/* 加载失败同样收尾进度条，避免卡在顶部 */}
      <RouteDone />
      <div className="w-100vw h-100vh flex flex-col justify-center items-center gap2">
        <Title heading={3}>{t("filePicker.loadFailed")}</Title>
        <Button onClick={() => window.location.reload()}>{t("filePicker.reload")}</Button>
      </div>
    </>
  );
};

/**
 * 页面外壳：以 pathname 作为 key，每次切换路由都重新挂载，
 * 从而触发 .route-page 的从左渐入动画（Soybean Admin 同款体验）。
 * 同时保证 <RouteDone /> 每次导航都会全新挂载并收尾进度条。
 */
const PageShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  // 机器监管是整屏画布：页面外壳必须撑满 Content 的可视高度，
  // 否则百分比高度无法解析，Three.js 容器会被压成 0 高度。
  const flush =
    location.pathname.startsWith("/machines") ||
    location.pathname.startsWith("/photo-plan") ||
    location.pathname.startsWith("/video-plan") ||
    location.pathname.startsWith("/data-analysis") ||
    location.pathname.startsWith("/legal/") ||
    location.pathname.startsWith("/s/") ||
    location.pathname.startsWith("/vs/");

  return (
    <div
      key={location.pathname}
      className={flush ? "route-page route-page--flush" : "route-page"}
    >
      {children}
    </div>
  );
};

/**
 * 路由页面统一封装：错误边界 + Suspense（加载占位）+ 切换动画 + 进度条收尾。
 * 页面（含懒加载 chunk）真正渲染完成后由 <RouteDone /> 触发 NProgress.done；
 * 进度条的 start 由顶层 <RouteProgress /> 与懒加载 import 发起时触发。
 */
const withRoute = (Component: LazyExoticComponent<ComponentType<any>>) => {
  return (
    <RouteErrorBoundary fallback={<RouteErrorFallback />}>
      <Suspense fallback={<RouteLoadingFallback />}>
        <PageShell>
          <RouteDone />
          <Component />
        </PageShell>
      </Suspense>
    </RouteErrorBoundary>
  );
};

export default withRoute;
