import React, { useMemo, useState } from "react";
import { Nav, Button, Avatar, Dropdown, Tag } from "@douyinfe/semi-ui";
import {
  IconMoon,
  IconSun,
  IconComment,
  IconUser,
  IconExit,
  IconDescend,
  IconLanguage,
  IconSemiLogo,
} from "@douyinfe/semi-icons";
import { Link, useLocation, useNavigate } from "react-router-dom";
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
import { LOGIN_PATH } from "@/routes/guards";
import { useAuthed } from "@/hooks/useAuthState";
const { Header } = Layout;

interface Props {
  /** 顶部混合布局：当前选中的顶级菜单 key */
  activeTopKey?: string;
  /** 顶部混合布局：顶级菜单选中回调（叶子项传 undefined 由路由驱动） */
  onTopMenuSelect?: (key: string | undefined) => void;
}

const HeaderBar: React.FC<Props> = ({ activeTopKey, onTopMenuSelect }) => {
  const [navDrawerVisible, setNavDrawerVisible] = useState<boolean>(false);
  const themeMode = useSelector((state: RootState) => state.theme.mode);
  const layoutMode = useSelector((state: RootState) => state.layout.mode);
  const { profile } = useSelector((state: RootState) => state.user);
  const { status: membership } = useSelector(
    (state: RootState) => state.membership
  );
  const locale = useSelector((state: RootState) => state.locale.locale);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const authed = useAuthed();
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
    if (layoutMode === "top-mix") {
      return topItems.map((item) => ({
        itemKey: item.itemKey,
        text: item.text,
        icon: item.icon,
      }));
    }
    // top：完整树（子菜单由 Semi 渲染为下拉）
    return topItems;
     
  }, [showTopMenu, layoutMode, topItems]);

  const navSelectedKey =
    layoutMode === "top-mix"
      ? activeTopKey ?? currentKey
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
    navigate("/profile");
  };

  const handleFeedback = () => {
    navigate("/feedback");
  };

  const handleLogin = () => {
    navigate(LOGIN_PATH, {
      state: { from: location.pathname + location.search },
    });
  };

  const handleLocale = (next: LocaleType) => {
    dispatch(setLocale(next));
  };

  /**
   * 主题切换：点击在 light 与 dark 两个模式间切换，
   * 并用 View Transition 从点击位置做圆形扩散过渡（不支持时自动降级为直接切换）。
   */
  const handleThemeToggle = (e: React.MouseEvent) => {
    const next = getNextThemeMode(themeMode);
    applyThemeModeWithTransition(next, dispatch, { x: e.clientX, y: e.clientY });
  };

  // 图标展示当前模式：亮色=太阳，暗色=月亮，跟随系统=桌面
  const themeIcon =
    themeMode === "dark" ? (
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
      className="app-top-header"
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
            {authed ? <Dropdown
              trigger="hover"
              position="bottom"
              render={
                <Dropdown.Menu>
                  <Dropdown.Item onClick={handleFeedback} icon={<IconComment />}>
                    {t("layout.feedback")}
                  </Dropdown.Item>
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
                {membership?.active ? (
                  <Tag color={membership.superadmin ? "blue" : "green"} size="small">
                    {membership.superadmin ? "管理员" : membership.planName || "会员"}
                  </Tag>
                ) : null}
              </div>
            </Dropdown>
            : (
              <Button type="primary" onClick={handleLogin}>
                登录 / 注册
              </Button>
            )}
          </>
        }
      />
      <NavDrawer
        visible={navDrawerVisible}
        onClose={() => setNavDrawerVisible(false)}
      />
    </Header>
  );
};

export default HeaderBar;
