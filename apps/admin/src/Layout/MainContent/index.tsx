// Layout/MainContent.tsx
import React from "react";
import { Layout } from "@douyinfe/semi-ui";
import { Outlet, useLocation } from "react-router-dom";
const { Content } = Layout;

const MainContent: React.FC = () => {
  const location = useLocation();
  // 机器监管是整屏 3D/2D 画布：去掉内边距、禁止外层滚动，把高度全部让出来
  const flush = location.pathname.startsWith("/machines");

  return (
    <Content
      className={flush ? "tx-app-content tx-app-content--flush" : "tx-app-content"}
      style={{
        boxSizing: "border-box",
        padding: flush ? 0 : "24px",
        overflow: flush ? "hidden" : "auto",
        height:
          "calc(100dvh - var(--semi-layout-header-height) - var(--semi-layout-footer-height))",
      }}
    >
      <Outlet />
    </Content>
  );
};

export default MainContent;
