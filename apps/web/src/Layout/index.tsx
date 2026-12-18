// Layout/index.tsx
import React from "react";
import { Layout } from "@douyinfe/semi-ui";
import SiderMenu from "./Aside";
import TopHeader from "./Header";
import MainContent from "./MainContent";
import FooterBar from "./Footer";
import { useMobileDetect } from "@/hooks/useIsMobile";
import { useLocation } from "react-router-dom";

const MainLayout: React.FC = () => {
  const location = useLocation();
  const { isMobile } = useMobileDetect(768);
  // 手机端强制使用顶部布局：即使桌面端保存过 side，也不要在 390px 里硬塞 220px 侧边栏。
  // 导航入口统一走顶栏汉堡按钮打开的 NavDrawer。
  const isFullscreenWorkspace =
    new URLSearchParams(location.search).get("fullscreen") === "1";
  // The contract-audit workspace always keeps navigation on the left on desktop.
  // Fullscreen intentionally removes only the left rail and keeps the top bar.
  const layoutMode = isMobile || isFullscreenWorkspace ? "top" : "side";
  return (
    <>
      {layoutMode === "side" && (
        <Layout style={{ height: "100vh", overflow: "hidden" }}>
          <SiderMenu />
          <Layout style={{ height: "100vh" }}>
            <TopHeader />
            <MainContent />
            <FooterBar />
          </Layout>
        </Layout>
      )}

      {layoutMode === "top" && (
        <Layout style={{ height: "100vh", overflow: "hidden" }}>
          <TopHeader />
          <MainContent />
          <FooterBar />
        </Layout>
      )}

    </>
  );
};

export default MainLayout;
