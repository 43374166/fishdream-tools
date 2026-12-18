import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Nav } from "@douyinfe/semi-ui";
import { IconHome, IconSemiLogo } from "@douyinfe/semi-icons";
import { Layout } from "@douyinfe/semi-ui";
import { HOME_KEY } from "../menuUtils";
import { useI18n } from "@/utils/i18n";
import { useUserMenu } from "../useUserMenu";

const { Sider } = Layout;

interface Props {
  /** 顶部混合布局：只渲染指定顶级菜单的子菜单 */
  rootKey?: string;
}

const Sidebar: React.FC<Props> = ({ rootKey }) => {
  const { t } = useI18n();
  const { data, currentKey, ancestorKeys } = useUserMenu();
  const [openKeys, setOpenKeys] = useState<string[]>([]);
  // 侧边栏宽度由这里显式控制：Semi 的 Sider 本身没有固定宽度，
  // Nav 内部 width:100% 在 flex 容器里可能被压成 0（侧边栏直接消失）。
  const [collapsed, setCollapsed] = useState(false);
  const siderWidth = collapsed ? 64 : 220;

  const title = import.meta.env.VITE_APP_TITLE;

  // 展示的菜单项：默认全部一级菜单；top-mix 模式下展示指定顶级菜单的子菜单。
  // 注意：top-mix 下如果顶级菜单本身没有子级（例如「广告管理」），不能返回空数组，
  // 否则侧边栏会只剩 logo 和底部按钮，看起来像导航消失了。
  const items = useMemo(() => {
    if (!data) return [];
    if (!rootKey) return data.items;
    const top = data.items.find((item) => item.itemKey === rootKey);
    if (!top) return data.items;
    return top.items && top.items.length > 0 ? top.items : [top];
  }, [data, rootKey]);

  // 选中项所在子菜单自动展开（刷新后也能看到选中项）
  useEffect(() => {
    if (ancestorKeys.length === 0) return;
    setOpenKeys((prev) => Array.from(new Set([...prev, ...ancestorKeys])));
  }, [ancestorKeys]);

  const handleOpenChange = (next: { openKeys?: Array<string | number> }) => {
    setOpenKeys((next.openKeys ?? []) as string[]);
  };

  return (
    <Sider
      style={{
        width: siderWidth,
        flex: `0 0 ${siderWidth}px`,
        height: "100%",
        overflow: "hidden",
      }}
    >
      <Nav
        selectedKeys={[currentKey]}
        openKeys={openKeys}
        onOpenChange={handleOpenChange}
        onCollapseChange={setCollapsed}
        renderWrapper={({ itemElement, isSubNav, props }) => {
          // 父级子菜单不包 Link，展开/收起由 Nav 自己处理
          if (isSubNav) return itemElement;
          const url = data?.keyToUrl[String(props.itemKey)];
          if (!url) return itemElement;
          return (
            <Link style={{ textDecoration: "none" }} to={url}>
              {itemElement}
            </Link>
          );
        }}
        style={{ maxWidth: 220, height: "100%" }}
        items={[
          ...(rootKey
            ? []
            : [{ itemKey: HOME_KEY, text: t("layout.home"), icon: <IconHome /> }]),
          ...items,
        ]}
        header={
          rootKey
            ? undefined // top-mix 模式下 logo 显示在顶栏
            : {
                logo: <IconSemiLogo style={{ fontSize: 36 }} />,
                text: title || "鱼梦工具",
              }
        }
        footer={{
          collapseButton: true,
        }}
      />
    </Sider>
  );
};

export default Sidebar;
