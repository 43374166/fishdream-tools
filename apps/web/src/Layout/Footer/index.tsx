// Layout/FooterBar.tsx
import React from "react";
import { IconBytedanceLogo } from "@douyinfe/semi-icons";
import { Layout, Typography } from "@douyinfe/semi-ui";
import { useLocation } from "react-router-dom";
const { Footer } = Layout;

const { Text } = Typography;
const FooterBar: React.FC = () => {
  const location = useLocation();
  const isDataAnalysis = location.pathname.startsWith("/data-analysis");

  return (
    <Footer
      className="app-footer"
      style={{
        display: "flex",
        justifyContent: "space-between",
        height: "var(--semi-layout-footer-height)",
        padding: "20px",
        color: "var(--semi-color-text-2)",
        backgroundColor: "rgba(var(--semi-grey-0), 1)",
      }}
    >
      <span style={{ display: "flex", alignItems: "center" }}>
        <IconBytedanceLogo size="large" style={{ marginRight: "8px" }} />
        <Text style={{ width: "280px" }} ellipsis={{ showTooltip: true }}>
          {isDataAnalysis
            ? "鱼梦工具 · 原文件仅在浏览器本地解析"
            : "鱼梦工具 · 原始文件保存于华为 OBS"}
        </Text>
      </span>
      <span>
        <Text style={{ marginRight: "24px" }}>AI 结果仅供参考</Text>
      </span>
    </Footer>
  );
};

export default FooterBar;
