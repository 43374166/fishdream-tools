// Layout/MainContent.tsx
import React from "react";
import { Layout } from "@douyinfe/semi-ui";
import { Outlet, useLocation } from "react-router-dom";
const { Content } = Layout;

const MainContent: React.FC = () => {
  const location = useLocation();
  const isGadgets = location.pathname.startsWith("/gadgets");
  // 机器监管是整屏 3D/2D 画布：去掉内边距、禁止外层滚动，把高度全部让出来
  const flush =
    location.pathname.startsWith("/contracts") ||
    location.pathname.startsWith("/contract-review") ||
    location.pathname.startsWith("/photo-plan") ||
    location.pathname.startsWith("/video-plan") ||
    location.pathname.startsWith("/ppt-generator") ||
    location.pathname.startsWith("/wechat-article") ||
    location.pathname.startsWith("/data-analysis") ||
    location.pathname.startsWith("/mind-map") ||
    location.pathname.startsWith("/markdown-image") ||
    location.pathname.startsWith("/markdown-document");

  return (
    <Content
      className={flush ? "tx-app-content tx-app-content--flush" : "tx-app-content"}
      style={{
        boxSizing: "border-box",
        padding: flush ? 0 : "24px",
        ...(isGadgets
          ? {
              overflowX: "hidden" as const,
              overflowY: "auto" as const,
              overscrollBehaviorX: "none" as const,
              WebkitOverflowScrolling: "touch" as const,
            }
          : { overflow: flush ? ("hidden" as const) : ("auto" as const) }),
        height:
          "calc(100dvh - var(--semi-layout-header-height) - var(--semi-layout-footer-height))",
      }}
    >
      <Outlet />
    </Content>
  );
};

export default MainContent;
