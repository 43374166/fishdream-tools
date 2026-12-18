import React, { useMemo, useState } from "react";
import { Nav, Button, Avatar, Dropdown } from "@douyinfe/semi-ui";
import {
  IconMoon,
  IconSetting,
  IconSun,
  IconDesktop,
  IconUser,
  IconExit,
  IconDescend,
  IconLanguage,
  IconHome,
  IconSemiLogo,
} from "@douyinfe/semi-icons";
import { Link, useNavigate } from "react-router-dom";
import SettingsDrawer from "../modules/SettingsDrawer";
import NavDrawer from "../modules/NavDrawer";
import { Layout } from "@douyinfe/semi-ui";
import { applyThemeModeWithTransition, getNextThemeMode } from "@/utils/theme";
import { useMobileDetect } from "@/hooks/useIsMobile";
import { useDispatch, useSelector } from "react-redux";
import { RootState } from "@/store/store";
import { logout } from "@/store/authSlice";
import { clearUserProfile } from "@/store/userSlice";
import { setLocale, LocaleType } from "@/store/localeSlice";
import { useI18n } from "@/utils/i18n";
import { useUserMenu } from "../useUserMenu";
import { HOME_KEY } from "../menuUtils";
const { Header } = Layout;

interface Props {
  /** 顶部混合布局：当前选中的顶级菜单 key */
  activeTopKey?: string;
  /** 顶部混合布局：顶级菜单选中回调（叶子项传 undefined 由路由驱动） */
  onTopMenuSelect?: (key: string | undefined) => void;
}

const HeaderBar: React.FC<Props> = ({ activeTopKey, onTopMenuSelect }) => {
  const [drawerVisible, setDrawerVisible] = useState<boolean>(false);
  const [navDrawerVisible, setNavDrawerVisible] = useState<boolean>(false);
  const themeMode = useSelector((state: RootState) => state.theme.mode);
  const layoutMode = useSelector((state: RootState) => state.layout.mode);
  const { profile } = useSelector((state: RootState) => state.user);
  const locale = useSelector((state: RootState) => state.locale.locale);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { data: menuData, currentKey } = useUserMenu();
  const { isMobile } = useMobileDetect(768);

  const title = import.meta.env.VITE_APP_TITLE;

  // 顶部/顶部混合布局：顶栏展示菜单。
  // 手机端一律走汉堡抽屉，顶栏只保留汉堡和账号操作，避免 390px 宽度塞进整棵菜单。
  const showTopMenu = !isMobile && (layoutMode === "top" || layoutMode === "top-mix");

  const topItems = menuData?.items ?? [];

  // top-mix：顶级菜单去除子级（子级在侧边栏展示）
  const navItems = useMemo(() => {
    if (!showTopMenu || topItems.length === 0) return [];
    const home = { itemKey: HOME_KEY, text: t("layout.home"), icon: <IconHome /> };
    if (layoutMode === "top-mix") {
      return [
        home,
        ...topItems.map((item) => ({
          itemKey: item.itemKey,
          text: item.text,
          icon: item.icon,
        })),
      ];
    }
    // top：完整树（子菜单由 Semi 渲染为下拉）
    return [home, ...topItems];

  }, [showTopMenu, layoutMode, topItems, t]);

  const navSelectedKey =
    layoutMode === "top-mix"
      ? currentKey === HOME_KEY
        ? HOME_KEY
        : activeTopKey
      : currentKey;

  const handleNavClick = (itemKey: string) => {
    if (layoutMode !== "top-mix") return;
    const item = topItems.find((top) => top.itemKey === itemKey);
    // 有子级：切换侧边栏；无子级（叶子）：由 Link 导航，选中态跟随路由
    onTopMenuSelect?.(item?.items?.length ? itemKey : undefined);
  };

  const handleLogout = () => {
    // 顺序很重要：先清认证状态（含 localStorage），再清用户资料。
    // 清完状态后 RequireAuth 当帧就会重定向到登录页 —— 这里的 navigate 只是
    // 「不必等守卫」的显式跳转，两者结果一致，不会互相打断。
    dispatch(logout());
    dispatch(clearUserProfile());
    // 用 replace：退出后不该还能「后退」回到需要登录的页面
    navigate("/auth/login", { replace: true });
  };

  const handleUserProfile = () => {
    // 跳转到个人中心
    navigate("/user-profile");
  };

  const handleLocale = (next: LocaleType) => {
    dispatch(setLocale(next));
  };

  /**
   * 主题切换：点击在 light → dark → system 三个模式间循环，
   * 并用 View Transition 从点击位置做圆形扩散过渡（不支持时自动降级为直接切换）。
   */
  const handleThemeToggle = (e: React.MouseEvent) => {
    const next = getNextThemeMode(themeMode);
    applyThemeModeWithTransition(next, dispatch, { x: e.clientX, y: e.clientY });
  };

  // 图标展示当前模式：亮色=太阳，暗色=月亮，跟随系统=桌面
  const themeIcon =
    themeMode === "system" ? (
      <IconDesktop size="large" />
    ) : themeMode === "dark" ? (
      <IconMoon size="large" />
    ) : (
      <IconSun size="large" />
    );

  // 获取用户昵称或用户名
  const getDisplayName = () => {
    if (profile?.userInfo?.nickname) {
      return profile.userInfo.nickname;
    }
    return profile?.username || "用户";
  };

  // 获取用户头像
  const getAvatarSrc = () => {
    return profile?.userInfo?.avatar || "";
  };

  // 获取头像显示文本（当没有头像时显示）
  const getAvatarText = () => {
    const name = getDisplayName();
    return name.charAt(0).toUpperCase();
  };

  return (
    <Header
      style={{
        height: "var(--semi-layout-header-height)",
      }}
    >
      <Nav
        mode="horizontal"
        header={{
          text:
            isMobile ? (
              <Button icon={<IconDescend />} onClick={() => setNavDrawerVisible(true)} />
            ) : showTopMenu ? (
              <div className="flex items-center gap-2">
                <IconSemiLogo style={{ fontSize: 28 }} />
                <span className="font-semibold">{title || "鱼梦工具"}</span>
              </div>
            ) : null,
        }}
        items={showTopMenu ? navItems : []}
        selectedKeys={showTopMenu && navSelectedKey ? [navSelectedKey] : []}
        onClick={(data) => handleNavClick(String(data.itemKey))}
        renderWrapper={({ itemElement, isSubNav, props }) => {
          if (!showTopMenu || isSubNav) return itemElement;
          const url = menuData?.keyToUrl[String(props.itemKey)];
          if (!url) return itemElement;
          return (
            <Link style={{ textDecoration: "none" }} to={url}>
              {itemElement}
            </Link>
          );
        }}
        footer={
          <>
            <Button
              theme="borderless"
              icon={themeIcon}
              className="!mr-3"
              title={t("settings.themeMode")}
              onClick={handleThemeToggle}
            />
            {!isMobile && (
              <Button
                theme="borderless"
                icon={<IconLanguage size="large" />}
                className="!mr-3"
                title={t("layout.language")}
                onClick={() => handleLocale(locale === "zh-CN" ? "en-US" : "zh-CN")}
              >{ locale === "zh-CN" ? "EN" : "中文" }</Button>
            )}
            {!isMobile && (
              <Button
                theme="borderless"
                icon={<IconSetting size="large" />}
                onClick={() => setDrawerVisible(true)}
                className="!mr-3"
                title={t("layout.settings")}
              />
            )}
            <Dropdown
              trigger="hover"
              position="bottom"
              render={
                <Dropdown.Menu>
                  <Dropdown.Item onClick={handleUserProfile} icon={<IconUser />}>
                    {t("layout.profile")}
                  </Dropdown.Item>
                  <Dropdown.Item onClick={handleLogout} icon={<IconExit />}>
                    {t("layout.logout")}
                  </Dropdown.Item>
                </Dropdown.Menu>
              }
            >
              <div className="flex items-center gap-2 cursor-pointer mr-3">
                <Avatar
                  src={getAvatarSrc()}
                  color="orange"
                  size="small"
                  style={{ cursor: "pointer" }}
                >
                  {getAvatarText()}
                </Avatar>
                <span
                  style={{ color: "var(--semi-color-text-0)" }}
                  className={isMobile ? "hidden" : ""}
                >
                  {getDisplayName()}
                </span>
              </div>
            </Dropdown>
          </>
        }
      />
      <SettingsDrawer
        visible={drawerVisible}
        onClose={() => setDrawerVisible(false)}
      />
      <NavDrawer
        visible={navDrawerVisible}
        onClose={() => setNavDrawerVisible(false)}
      />
    </Header>
  );
};

export default HeaderBar;
