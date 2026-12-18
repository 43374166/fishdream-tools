// Layout/index.tsx
import React, { useState } from "react";
import { Layout } from "@douyinfe/semi-ui";
import SiderMenu from "./Aside";
import TopHeader from "./Header";
import MainContent from "./MainContent";
import FooterBar from "./Footer";
import { useSelector } from "react-redux";
import { RootState } from "@/store/store";
import { useUserMenu } from "./useUserMenu";
import { useMobileDetect } from "@/hooks/useIsMobile";

const MainLayout: React.FC = () => {
  const savedLayoutMode = useSelector((state: RootState) => state.layout.mode);
  const { isMobile } = useMobileDetect(768);
  // 手机端强制使用顶部布局：即使桌面端保存过 side，也不要在 390px 里硬塞 220px 侧边栏。
  // 导航入口统一走顶栏汉堡按钮打开的 NavDrawer。
  const layoutMode = isMobile ? "top" : savedLayoutMode;
  const { data: menuData, topMenuKey: routeTopKey } = useUserMenu();

  // 顶部混合布局：当前选中的顶级菜单（用户点击覆盖，否则跟随路由）
  const [topMenuKey, setTopMenuKey] = useState<string | undefined>(undefined);
  const effectiveTopKey = topMenuKey ?? routeTopKey ?? menuData?.items?.[0]?.itemKey;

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

      {layoutMode === "mix" && (
        <Layout style={{ height: "100vh", overflow: "hidden" }}>
          <TopHeader />
          <Layout style={{ flex: 1, minHeight: 0 }}>
            <SiderMenu />
            <MainContent />
          </Layout>
          <FooterBar />
        </Layout>
      )}

      {layoutMode === "top-mix" && (
        <Layout style={{ height: "100vh", overflow: "hidden" }}>
          <TopHeader
            activeTopKey={effectiveTopKey}
            onTopMenuSelect={setTopMenuKey}
          />
          <Layout style={{ flex: 1, minHeight: 0 }}>
            <SiderMenu rootKey={effectiveTopKey} />
            <MainContent />
          </Layout>
          <FooterBar />
        </Layout>
      )}
    </>
  );
};

export default MainLayout;
