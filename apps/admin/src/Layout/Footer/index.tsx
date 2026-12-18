// Layout/FooterBar.tsx
import React from "react";
import { IconBytedanceLogo } from "@douyinfe/semi-icons";
import { Layout, Typography } from "@douyinfe/semi-ui";
const { Footer } = Layout;

const { Text } = Typography;
const FooterBar: React.FC = () => {
  return (
    <Footer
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
        <Text style={{ width: "200px"}} ellipsis={{ showTooltip: true }}>Copyright © 2019 ByteDance. All Rights Reserved. </Text>
      </span>
      <span>
        <Text style={{ marginRight: "24px" }}>鱼梦工具客服</Text>
      </span>
    </Footer>
  );
};

export default FooterBar;
