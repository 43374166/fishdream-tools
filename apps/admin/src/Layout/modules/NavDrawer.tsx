import React, { useEffect, useMemo, useState } from "react";
import { SideSheet, Nav, Button } from "@douyinfe/semi-ui";
import { useLocation, useNavigate } from "react-router-dom";
import {
  IconHome,
  IconSemiLogo,
  IconSetting,
  IconCode,
  IconMail,
  IconUser,
  IconUserGroup,
} from "@douyinfe/semi-icons";
import { fetchGetUserRoutes } from "@/api/System";
import {
  HOME_KEY,
  HOME_URL,
  filterAdminMenus,
  findSelectedKey,
  getAncestorKeys,
  translateMenuName,
} from "../menuUtils";
import { useI18n } from "@/utils/i18n";
import { MenuIcon } from "@/components/MenuIcon";
import { getMenuFallbackIcon } from "../menuIcons";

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

const LayoutSwitcher: React.FC<Props> = ({ visible, onClose }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();
  const [navItems, setNavItems] = useState<NavItem[]>([]);
  // 受控展开的子菜单（保留用户手动开合 + 跟随当前路由自动展开）
  const [openKeys, setOpenKeys] = useState<string[]>([]);

  const title = import.meta.env.VITE_APP_TITLE || "鱼梦工具";

  // 菜单映射到导航项：仅一级菜单有图标，子菜单统一只显示文字
  const menuToNavItems = (
    menuList: Api.System.Menu[],
    depth = 0
  ): NavItem[] => {
    return menuList.map((menu) => {
      const { icon, name, component, children, url } = menu;
      const item: NavItem = {
        itemKey: component,
        icon:
          depth === 0
            ? icon
              ? <MenuIcon icon={icon} />
              : getMenuFallbackIcon(component)
            : undefined,
        text: translateMenuName(component, name),
        url: url,
      };
      if (children && children.length > 0) {
        item.items = menuToNavItems(children, depth + 1);
      }
      return item;
    });
  };

  // 获取用户菜单
  const getMenuList = async () => {
    try {
      const { data, error } = await fetchGetUserRoutes();
      if (!error && data?.rows) {
        // 后端根节点 Root 只用于分组；直接渲染它的 children 作为一级菜单，
        // 否则一级菜单会被当成 depth=1 而丢掉图标。
        const root = data.rows.find((item) => item.component === "Root");
        const menuList = root?.children?.length ? root.children : data.rows;
        setNavItems(menuToNavItems(filterAdminMenus(menuList), 0));
      }
    } catch (error) {
      console.error("获取菜单失败:", error);
    }
  };

  useEffect(() => {
    if (visible) {
      getMenuList();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // 默认导航项（如果API没有返回数据）
  const defaultNavItems: NavItem[] = [
    {
      itemKey: HOME_KEY,
      text: t("layout.home"),
      icon: <IconHome />,
      url: HOME_URL,
    },
    {
      itemKey: "AIAdmin",
      text: t("menu.AIAdmin"),
      icon: <IconSetting />,
      url: "/admin/ai",
    },
    {
      itemKey: "AdminUsers",
      text: t("menu.AdminUsers"),
      icon: <IconUserGroup />,
      url: "/admin/users",
    },
    {
      itemKey: "MailAdmin",
      text: t("menu.MailAdmin"),
      icon: <IconMail />,
      url: "/admin/mail",
    },
    {
      itemKey: "QQLoginAdmin",
      text: t("menu.QQLoginAdmin"),
      icon: <IconUser />,
      url: "/admin/qq-login",
    },
    {
      itemKey: "MembershipAdmin",
      text: t("menu.MembershipAdmin"),
      icon: <IconSetting />,
      url: "/admin/membership",
    },
    {
      itemKey: "MembershipUsersAdmin",
      text: t("menu.MembershipUsersAdmin"),
      icon: <IconUserGroup />,
      url: "/admin/membership/users",
    },
    {
      itemKey: "Setting",
      text: t("menu.Setting"),
      icon: <IconSetting />,
      items: [
        {
          itemKey: "Role",
          text: t("menu.Role"),
          url: "/system/role",
        },
        {
          itemKey: "Menu",
          text: t("menu.Menu"),
          url: "/menu",
        },
      ],
    },
    {
      itemKey: "Editor",
      text: t("menu.Editor"),
      icon: <IconCode />,
      url: "/editor",
    },
  ];

  const displayNavItems = useMemo<NavItem[]>(
    () =>
      navItems.length > 0
        ? [
            {
              itemKey: HOME_KEY,
              text: t("layout.home"),
              icon: <IconHome />,
              url: HOME_URL,
            },
            ...navItems,
          ]
        : defaultNavItems,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [navItems]
  );

  // 由最终渲染的导航树生成 url / 父子映射
  const { urlByKey, parentByKey } = useMemo(() => {
    const urlByKey: Record<string, string> = {};
    const parentByKey: Record<string, string> = {};

    const walk = (items: NavItem[], parentKey?: string) => {
      items.forEach((item) => {
        if (parentKey) {
          parentByKey[item.itemKey] = parentKey;
        }
        if (item.url) {
          urlByKey[item.itemKey] = item.url.startsWith("/") ? item.url : `/${item.url}`;
        }
        if (item.items) {
          walk(item.items, item.itemKey);
        }
      });
    };

    walk(displayNavItems);
    return { urlByKey, parentByKey };
  }, [displayNavItems]);

  // 当前路由对应的菜单项（刷新后也能正确选中）
  const currentKey = useMemo(
    () => findSelectedKey(location.pathname, urlByKey),
    [location.pathname, urlByKey]
  );

  // 选中项所在的父级链，自动展开
  const ancestorKeys = useMemo(
    () => getAncestorKeys(currentKey, parentByKey),
    [currentKey, parentByKey]
  );

  useEffect(() => {
    if (ancestorKeys.length === 0) return;
    setOpenKeys((prev) => Array.from(new Set([...prev, ...ancestorKeys])));
  }, [ancestorKeys]);

  // 处理导航点击
  const handleNavClick = (itemKey: string) => {
    const path = urlByKey[itemKey];
    if (path) {
      navigate(path);
      onClose(); // 关闭抽屉
    }
  };

  const handleOpenChange = (data: { openKeys?: Array<string | number> }) => {
    setOpenKeys((data.openKeys ?? []) as string[]);
  };

  return (
    <SideSheet
      title={title}
      visible={visible}
      placement="left"
      onCancel={onClose}
      width={280}
      style={{
        zIndex: 1001,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          gap: "24px",
        }}
      >
        {/* 导航菜单部分 */}
        <div style={{ flex: 1, overflow: "auto" }}>
          <h4
            style={{
              margin: "0 0 12px 0",
              color: "var(--semi-color-text-1)",
              fontSize: "14px",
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
            style={{
              maxWidth: "100%",
              border: "none",
            }}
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

        {/* 底部操作按钮 */}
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

export default LayoutSwitcher;
