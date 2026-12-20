import React, { useEffect, useMemo, useState } from "react";
import { SideSheet, Nav, Button } from "@douyinfe/semi-ui";
import { useLocation, useNavigate } from "react-router-dom";
import { IconSemiLogo } from "@douyinfe/semi-icons";
import { findSelectedKey, getAncestorKeys } from "../menuUtils";
import { useI18n } from "@/utils/i18n";
import { useUserMenu } from "../useUserMenu";

interface Props {
  visible: boolean;
  onClose: () => void;
}

type NavItem = {
  itemKey: string;
  icon?: React.ReactNode;
  text: string;
  items?: NavItem[];
  url?: string;
};

const DEFAULT_NAV_ITEMS: NavItem[] = [
  {
    itemKey: "PhotoPlan",
    text: "拍照策划",
    url: "/photo-plan",
  },
  {
    itemKey: "VideoPlan",
    text: "视频策划",
    url: "/video-plan",
  },
  {
    itemKey: "MarkdownImage",
    text: "MD 转图",
    url: "/markdown-image",
  },
  {
    itemKey: "MarkdownDocument",
    text: "MD 转文档",
    url: "/markdown-document",
  },
  {
    itemKey: "GadgetsGroup",
    text: "小工具",
    items: [
      {
        itemKey: "ContractManagement",
        text: "合同管理",
        url: "/contracts",
      },
      {
        itemKey: "ContractReview",
        text: "合同审计",
        url: "/contract-review",
      },
      {
        itemKey: "MindMap",
        text: "思维导图",
        url: "/mind-map",
      },
      {
        itemKey: "PptGenerator",
        text: "PPT制作",
        url: "/ppt-generator",
      },
      {
        itemKey: "WechatArticle",
        text: "公众号 AI 排版",
        url: "/wechat-article",
      },
      {
        itemKey: "DataAnalysis",
        text: "数据分析",
        url: "/data-analysis",
      },
      {
        itemKey: "GadgetQrCode",
        text: "二维码生成",
        url: "/gadgets/qr-code",
      },
      {
        itemKey: "GadgetDateReminder",
        text: "日期提醒",
        url: "/gadgets/date-reminder",
      },
      {
        itemKey: "GadgetBigScreenText",
        text: "大屏文字",
        url: "/gadgets/big-screen-text",
      },
      {
        itemKey: "GadgetCutoutGrid",
        text: "抠人九宫格",
        url: "/gadgets/cutout-grid",
      },
    ],
  },
  {
    itemKey: "Feedback",
    text: "反馈意见",
    url: "/feedback",
  },
];

const NavDrawer: React.FC<Props> = ({ visible, onClose }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();
  const [navItems, setNavItems] = useState<NavItem[]>([]);
  const { data: userMenuData } = useUserMenu();
  const [openKeys, setOpenKeys] = useState<string[]>([]);

  const title = import.meta.env.VITE_APP_TITLE || "鱼梦工具";

  useEffect(() => {
    if (!userMenuData) return;
    const mapMenu = (items: typeof userMenuData.items): NavItem[] =>
      items.map((item) => ({
        itemKey: item.itemKey,
        icon: item.icon,
        text: item.text,
        url: item.url,
        items: item.items ? mapMenu(item.items) : undefined,
      }));
    setNavItems(mapMenu(userMenuData.items));
  }, [userMenuData]);

  const displayNavItems = useMemo<NavItem[]>(
    () => (navItems.length > 0 ? navItems : DEFAULT_NAV_ITEMS),
    [navItems]
  );

  const { urlByKey, parentByKey } = useMemo(() => {
    const urlMap: Record<string, string> = {};
    const parentMap: Record<string, string> = {};

    const walk = (items: NavItem[], parentKey?: string) => {
      items.forEach((item) => {
        if (parentKey) parentMap[item.itemKey] = parentKey;
        if (item.url) {
          urlMap[item.itemKey] = item.url.startsWith("/")
            ? item.url
            : `/${item.url}`;
        }
        if (item.items) walk(item.items, item.itemKey);
      });
    };

    walk(displayNavItems);
    return { urlByKey: urlMap, parentByKey: parentMap };
  }, [displayNavItems]);

  const currentKey = useMemo(
    () => findSelectedKey(location.pathname, urlByKey),
    [location.pathname, urlByKey]
  );

  const ancestorKeys = useMemo(
    () => getAncestorKeys(currentKey, parentByKey),
    [currentKey, parentByKey]
  );

  useEffect(() => {
    if (ancestorKeys.length === 0) return;
    setOpenKeys((previous) =>
      Array.from(new Set([...previous, ...ancestorKeys]))
    );
  }, [ancestorKeys]);

  const handleNavClick = (itemKey: string) => {
    const path = urlByKey[itemKey];
    if (!path) return;
    navigate(path);
    onClose();
  };

  const handleOpenChange = (data: {
    openKeys?: Array<string | number>;
  }) => {
    setOpenKeys((data.openKeys ?? []) as string[]);
  };

  return (
    <SideSheet
      title={title}
      visible={visible}
      placement="left"
      onCancel={onClose}
      width={280}
      style={{ zIndex: 1001 }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          gap: 24,
        }}
      >
        <div style={{ flex: 1, overflow: "auto" }}>
          <h4
            style={{
              margin: "0 0 12px",
              color: "var(--semi-color-text-1)",
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {t("layout.navMenu")}
          </h4>
          <Nav
            className="mobile-nav"
            isCollapsed={false}
            selectedKeys={[currentKey]}
            openKeys={openKeys}
            onOpenChange={handleOpenChange}
            style={{ maxWidth: "100%", border: "none" }}
            items={displayNavItems}
            onClick={(data) => handleNavClick(data.itemKey as string)}
            header={{
              logo: <IconSemiLogo style={{ fontSize: 24 }} />,
              text: t("layout.quickNav"),
              style: {
                padding: "12px 0",
                borderBottom: "1px solid var(--semi-color-border)",
              },
            }}
            footer={{
              style: {
                padding: "12px 0",
                borderTop: "1px solid var(--semi-color-border)",
                textAlign: "center",
              },
            }}
          />
        </div>
        <div
          style={{
            padding: "16px 0",
            borderTop: "1px solid var(--semi-color-border)",
          }}
        >
          <Button
            theme="borderless"
            type="tertiary"
            style={{ width: "100%" }}
            onClick={onClose}
          >
            {t("layout.closeMenu")}
          </Button>
        </div>
      </div>
    </SideSheet>
  );
};

export default NavDrawer;
