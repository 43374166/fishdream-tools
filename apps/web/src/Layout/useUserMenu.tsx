// 用户菜单数据共享 hook：Sidebar / Header 共用一次接口请求
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { fetchGetUserRoutes } from "@/api/System";
import { registerUserMenuInvalidator } from "@/utils/menuCache";
import { HOME_KEY, HOME_URL, findSelectedKey, getAncestorKeys, translateMenuName } from "./menuUtils";
import { MenuIcon } from "@/components/MenuIcon";
import { getMenuFallbackIcon } from "./menuIcons";
import { useI18n } from "@/utils/i18n";
import { useAuthed } from "@/hooks/useAuthState";

export interface MenuItem {
  itemKey: string;
  icon?: ReactNode;
  text: string;
  items?: MenuItem[];
  url?: string;
}

export interface UserMenuData {
  items: MenuItem[]; // 一级菜单
  keyToUrl: Record<string, string>; // itemKey -> url（含首页）
  urlByKey: Record<string, string>; // url -> itemKey
  parentByKey: Record<string, string>; // itemKey -> 父级 itemKey
  topKeyByItem: Record<string, string>; // 叶子 itemKey -> 顶级 itemKey
}

let cachedPromise: Promise<UserMenuData> | null = null;

/** 已挂载的订阅者（侧边栏 / 顶栏）。菜单管理保存后要让它们立刻拿到新菜单，否则只能刷新页面。 */
const listeners = new Set<(data: UserMenuData) => void>();

/** tinyint 容错：字段缺失（老接口 / 空值）时按「启用、显示」处理，绝不因为脏数据把菜单藏了 */
const isEnabled = (menu: Api.System.Menu) => Number(menu.status ?? 1) !== 0;
const isVisible = (menu: Api.System.Menu) => Number(menu.isShow ?? 1) !== 0;

const PLATFORM_COMPONENTS = new Set([
  'Root',
  'ContractManagement',
  'ContractReview',
  'MindMap',
  'MarkdownImage',
  'MarkdownDocument',
  'PptGenerator',
  'WechatArticle',
  'DataAnalysis',
  'PhotoPlan',
  'VideoPlan',
  'UserProfile',
]);

const PLATFORM_MENU_META: Record<
  string,
  { name: string; url: string }
> = {
  ContractManagement: { name: '合同管理', url: '/contracts' },
  ContractReview: { name: '合同审计', url: '/contract-review' },
  MindMap: { name: '思维导图', url: '/mind-map' },
  MarkdownImage: { name: 'MD 转图', url: '/markdown-image' },
  MarkdownDocument: { name: 'MD 转文档', url: '/markdown-document' },
  PptGenerator: { name: 'PPT制作', url: '/ppt-generator' },
  WechatArticle: { name: '公众号 AI 排版', url: '/wechat-article' },
  DataAnalysis: { name: '数据分析', url: '/data-analysis' },
  PhotoPlan: { name: '拍照策划', url: '/photo-plan' },
  VideoPlan: { name: '视频策划', url: '/video-plan' },
};

const PRIMARY_MENU_ORDER = [
  'PhotoPlan',
  'VideoPlan',
  'MarkdownImage',
  'MarkdownDocument',
] as const;

const STANDALONE_MENU_KEYS = new Set(['UserProfile', 'Feedback']);

const GUEST_GADGET_ITEMS: MenuItem[] = [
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
];

/** Keep the contract studio client focused while retaining backend RBAC. */
const filterPlatformMenus = (menus: Api.System.Menu[]): Api.System.Menu[] =>
  menus
    .map((menu) => {
      const children = filterPlatformMenus(menu.children ?? []);
      if (!PLATFORM_COMPONENTS.has(menu.component) && children.length === 0) return null;
      return { ...menu, children };
    })
    .filter(Boolean) as Api.System.Menu[];

/**
 * 按 status / isShow 裁剪菜单树：
 * - status = 0（停用）：该菜单连同整棵子树都不进侧边栏；
 * - isShow = 0（不显示）：只隐藏它自己，子菜单上提一级继续显示 —— 这样「不显示」
 *   才能表达「这一层不要出现在导航里，但子页面照常可达」，而不是和「停用」重复。
 */
const pruneMenus = (menus: Api.System.Menu[]): Api.System.Menu[] => {
  const result: Api.System.Menu[] = [];
  menus.forEach((menu) => {
    if (!isEnabled(menu)) return;
    const children = pruneMenus(menu.children ?? []);
    if (isVisible(menu)) {
      result.push({ ...menu, children });
    } else {
      result.push(...children);
    }
  });
  return result;
};

const buildMenuData = (menuList: Api.System.Menu[]): UserMenuData => {
  const urlByKey: Record<string, string> = {};
  const parentByKey: Record<string, string> = {};
  const usedKeys = new Set<string>();

  /**
   * component 是导航项的唯一 key。脏数据（空值 / 重名）会让侧边栏串选中态，
   * 这里做兜底并留下告警，保证导航仍然可用；管理页会把这些数据标出来。
   */
  const resolveKey = (menu: Api.System.Menu): string => {
    const base = (menu.component ?? "").trim();
    const preferred = base || `menu-${menu.id}`;
    if (!usedKeys.has(preferred)) {
      usedKeys.add(preferred);
      return preferred;
    }
    const unique = `${preferred}#${menu.id}`;
    console.warn(
      `[useUserMenu] 菜单 component ${base ? `「${base}」` : "（空）"}重复（id=${menu.id}），已回退为 ${unique}`
    );
    usedKeys.add(unique);
    return unique;
  };

  const walk = (menus: Api.System.Menu[], parentKey?: string): MenuItem[] => {
    return menus.map((menu) => {
      const { icon, name, children } = menu;
      const meta = PLATFORM_MENU_META[menu.component ?? ''];
      const url = meta?.url ?? menu.url;
      const itemKey = resolveKey(menu);
      const childMenus = children ?? [];

      const item: MenuItem = {
        itemKey,
        icon: icon ? <MenuIcon icon={icon} /> : getMenuFallbackIcon(itemKey),
        text: meta?.name ?? name,
        url: url || undefined,
      };

      if (childMenus.length > 0) {
        item.items = walk(childMenus, itemKey);
      }
      if (parentKey) {
        parentByKey[itemKey] = parentKey;
      }
      if (url) {
        urlByKey[itemKey] = url.startsWith("/") ? url : `/${url}`;
      }
      return item;
    });
  };

  const navItems = walk(filterPlatformMenus(pruneMenus(menuList)));

  // 历史数据用 id=1 的虚拟根「Root」包了一层，这里把它拆平；
  // 同时兼容直接挂在 parentId=0 下的顶级菜单，两种数据都不会被吞掉。
  const items: MenuItem[] = [];
  navItems.forEach((item) => {
    if (item.itemKey === "Root") {
      items.push(...(item.items ?? []));
    } else {
      items.push(item);
    }
  });

  // 平台自带的小工具入口不依赖后端菜单表，确保所有登录用户都能直接使用。
  const localGadgetItems: MenuItem[] = [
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
  ];
  const localGadgetKeys = new Set([
    "GadgetsGroup",
    "GadgetQrCode",
    "GadgetDateReminder",
    "GadgetBigScreenText",
    "GadgetCutoutGrid",
  ]);
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (localGadgetKeys.has(items[index].itemKey) || items[index].text === "小工具") {
      items.splice(index, 1);
    }
  }
  localGadgetItems.forEach((item) => {
    if (item.url) urlByKey[item.itemKey] = item.url;
  });

  // 主导航只保留四个高频创作入口，其余已授权工具统一折叠进「小工具」。
  // 这个重排只影响展示顺序，不移除后端返回的权限项。
  const primaryKeySet = new Set<string>(PRIMARY_MENU_ORDER);
  const primaryByKey = new Map(
    items
      .filter((item) => primaryKeySet.has(item.itemKey))
      .map((item) => [item.itemKey, item])
  );
  const primaryItems = PRIMARY_MENU_ORDER
    .map((key) => primaryByKey.get(key))
    .filter((item): item is MenuItem => Boolean(item));

  const toolItems: MenuItem[] = [];
  const standaloneItems: MenuItem[] = [];
  let feedbackItem: MenuItem | undefined;
  items.forEach((item) => {
    if (primaryKeySet.has(item.itemKey)) return;
    if (item.itemKey === "Feedback") {
      feedbackItem = item;
      return;
    }
    if (STANDALONE_MENU_KEYS.has(item.itemKey)) {
      standaloneItems.push(item);
      return;
    }
    toolItems.push(item);
  });

  const gadgetItems = [...toolItems, ...localGadgetItems];
  const gadgetGroup: MenuItem = {
    itemKey: "GadgetsGroup",
    icon: getMenuFallbackIcon("GadgetsGroup"),
    text: "小工具",
    items: gadgetItems,
  };

  if (!feedbackItem) {
    feedbackItem = {
      itemKey: "Feedback",
      icon: getMenuFallbackIcon("Feedback"),
      text: "反馈意见",
      url: "/feedback",
    };
    urlByKey.Feedback = "/feedback";
  }

  items.splice(
    0,
    items.length,
    ...primaryItems,
    gadgetGroup,
    ...standaloneItems,
    feedbackItem
  );

  // 重建分组后的父级关系，保证当前路由位于小工具子菜单时能自动展开。
  primaryItems.forEach((item) => delete parentByKey[item.itemKey]);
  standaloneItems.forEach((item) => delete parentByKey[item.itemKey]);
  delete parentByKey[feedbackItem.itemKey];
  gadgetItems.forEach((item) => {
    parentByKey[item.itemKey] = "GadgetsGroup";
  });

  // 只有一级菜单显示图标；所有子菜单（设置、纺织订单、小玩意等下面的项）
  // 都只显示文字，避免手机抽屉和桌面侧边栏在子级重复堆图标。
  const stripChildIcons = (nodes: MenuItem[], depth = 0): MenuItem[] =>
    nodes.map((node) => ({
      ...node,
      icon:
        depth === 0
          ? node.icon ?? getMenuFallbackIcon(node.itemKey)
          : undefined,
      items: node.items ? stripChildIcons(node.items, depth + 1) : undefined,
    }));
  const finalItems = stripChildIcons(items);

  // itemKey -> url（含首页）
  const keyToUrl: Record<string, string> = { [HOME_KEY]: HOME_URL };
  Object.entries(urlByKey).forEach(([key, url]) => {
    keyToUrl[key] = url;
  });

  // 叶子 -> 顶级菜单映射（用于顶部混合布局的侧边栏联动）
  const topKeyByItem: Record<string, string> = {};
  const mapTopKey = (topKey: string, node: MenuItem) => {
    if (node.items && node.items.length > 0) {
      node.items.forEach((child) => mapTopKey(topKey, child));
    } else {
      topKeyByItem[node.itemKey] = topKey;
    }
  };
  items.forEach((item) => mapTopKey(item.itemKey, item));

  return { items: finalItems, keyToUrl, urlByKey, parentByKey, topKeyByItem };
};

const buildGuestMenuData = (): UserMenuData => {
  const primaryItems: MenuItem[] = [
    {
      itemKey: 'PhotoPlan',
      icon: getMenuFallbackIcon('PhotoPlan'),
      text: '拍照策划',
      url: '/photo-plan',
    },
    {
      itemKey: 'VideoPlan',
      icon: getMenuFallbackIcon('VideoPlan'),
      text: '视频策划',
      url: '/video-plan',
    },
    {
      itemKey: 'MarkdownImage',
      icon: getMenuFallbackIcon('MarkdownImage'),
      text: 'MD 转图',
      url: '/markdown-image',
    },
    {
      itemKey: 'MarkdownDocument',
      icon: getMenuFallbackIcon('MarkdownDocument'),
      text: 'MD 转文档',
      url: '/markdown-document',
    },
  ];
  const gadgetItems = GUEST_GADGET_ITEMS.map((item) => ({ ...item }));
  const items: MenuItem[] = [
    ...primaryItems,
    {
      itemKey: 'GadgetsGroup',
      icon: getMenuFallbackIcon('GadgetsGroup'),
      text: '小工具',
      items: gadgetItems,
    },
  ];
  const urlByKey: Record<string, string> = {};
  const parentByKey: Record<string, string> = {};
  const topKeyByItem: Record<string, string> = {};
  items.forEach((item) => {
    if (item.url) {
      urlByKey[item.itemKey] = item.url;
      topKeyByItem[item.itemKey] = item.itemKey;
    }
    item.items?.forEach((child) => {
      if (child.url) {
        urlByKey[child.itemKey] = child.url;
        topKeyByItem[child.itemKey] = item.itemKey;
      }
      parentByKey[child.itemKey] = item.itemKey;
    });
  });
  return {
    items,
    keyToUrl: { [HOME_KEY]: HOME_URL, ...urlByKey },
    urlByKey,
    parentByKey,
    topKeyByItem,
  };
};

const fetchUserMenu = (): Promise<UserMenuData> => {
  if (!cachedPromise) {
    cachedPromise = fetchGetUserRoutes().then(({ data, error }) => {
      // 关键：请求失败（后端重启/401/网络抖动）时 flat request 返回 { data: null, error }，
      // 若把空数据缓存起来，菜单将永远为空、选中态永远停在 Home。
      if (error || !data) {
        cachedPromise = null; // 失败不缓存，允许下次重试
        throw error ?? new Error("菜单数据加载失败");
      }
      return buildMenuData(data.rows ?? []);
    });
  }
  return cachedPromise;
};

/** 清空后的菜单数据：导航为空，选中态回到首页 */
const emptyMenuData = (): UserMenuData => ({
  items: [],
  keyToUrl: { [HOME_KEY]: HOME_URL },
  urlByKey: {},
  parentByKey: {},
  topKeyByItem: {},
});

/** 清空菜单缓存（退出登录 / 登录态失效时调用，避免下次登录沿用上一个账号的权限） */
export const clearUserMenuCache = () => {
  cachedPromise = null;
  const empty = emptyMenuData();
  listeners.forEach((listener) => listener(empty));
};

/**
 * 判断错误是否属于「登录态失效」。
 *
 * 401 时**绝对不能重试**：useUserMenu 原本失败后固定 3 秒重试一次，
 * token 过期时就会变成「每 3 秒一次 401」的无限循环 —— 每次 401 又会去清登录态、
 * 弹提示，页面于是在首页反复重渲染，用户看到的就是一直闪屏。
 * 登录态问题交给路由守卫处理，重试没有意义。
 */
const isAuthError = (error: unknown): boolean => {
  if (!error || typeof error !== "object") return false;
  const resp = (error as { response?: { status?: number; data?: { code?: unknown } } }).response;
  if (!resp) return false; // 网络层错误（无 response）：照旧走 3 秒重试，等待后端恢复
  return resp.status === 401 || resp.status === 403 || String(resp.data?.code ?? "") === "401";
};

/** 强制刷新菜单数据（如菜单管理增删改后调用），并通知已挂载的侧边栏立即更新 */
export const refreshUserMenu = async (): Promise<UserMenuData> => {
  cachedPromise = null;
  const data = await fetchUserMenu();
  // 只重置缓存是不够的：useUserMenu 把结果存在组件 state 里，
  // 不通知订阅者的话，侧边栏要等组件重新挂载才会变。
  listeners.forEach((listener) => listener(data));
  return data;
};

/**
 * 用户菜单数据 + 当前选中态
 * @returns data 菜单数据（异步加载，初始为 null）
 */
export function useUserMenu() {
  const location = useLocation();
  const { locale } = useI18n();
  const authed = useAuthed();
  const [data, setData] = useState<UserMenuData | null>(() =>
    authed ? null : buildGuestMenuData()
  );

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    // 菜单管理保存后 refreshUserMenu 会推新数据过来，这里直接换掉本地 state
    const apply = (next: UserMenuData) => {
      if (alive) setData(next);
    };
    listeners.add(apply);

    if (!authed) {
      apply(buildGuestMenuData());
      return () => {
        alive = false;
        listeners.delete(apply);
      };
    }

    const load = () => {
      fetchUserMenu()
        .then(apply)
        .catch((err) => {
          // 登录态失效：交给路由守卫去跳登录页，这里既不重试也不留定时器
          if (isAuthError(err)) return;
          // 其它失败（后端重启 / 网络抖动）3 秒后自动重试，页面可自愈，无需手动刷新
          if (alive) timer = setTimeout(load, 3000);
        });
    };

    load();
    return () => {
      alive = false;
      listeners.delete(apply);
      if (timer) clearTimeout(timer);
    };
  }, [authed]);

  // 交给请求拦截器一个「清缓存」入口（它不能反向 import 本模块，理由见函数注释）
  useEffect(() => {
    registerUserMenuInvalidator(clearUserMenuCache);
    return () => registerUserMenuInvalidator(null);
  }, []);

  // 菜单名称国际化：切换语言时重建 items（keyToUrl 等映射表保持原对象）
  const localizedItems = useMemo(() => {
    const localize = (items: MenuItem[]): MenuItem[] =>
      items.map((item) => ({
        ...item,
        text: translateMenuName(item.itemKey, item.text),
        items: item.items ? localize(item.items) : undefined,
      }));
    return localize(data?.items ?? []);
    // translateMenuName 内部读取当前语言，locale 参与依赖才能触发重算
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, locale]);

  const localizedData = useMemo(
    () => (data ? { ...data, items: localizedItems } : null),
    [data, localizedItems]
  );

  // 当前路由对应的菜单项
  const currentKey = useMemo(
    () => (data ? findSelectedKey(location.pathname, data.urlByKey) : HOME_KEY),
    [data, location.pathname]
  );
  // 选中项所在的父级链（不含 Root）
  const ancestorKeys = useMemo(
    () =>
      data
        ? getAncestorKeys(currentKey, data.parentByKey).filter((key) => key !== "Root")
        : [],
    [data, currentKey]
  );

  // 当前顶级菜单 key（顶部混合布局使用）
  const topMenuKey = useMemo(() => {
    if (!data) return undefined;
    if (ancestorKeys.length > 0) return ancestorKeys[0];
    if (currentKey === HOME_KEY) return undefined;
    return data.topKeyByItem[currentKey];
  }, [data, ancestorKeys, currentKey]);

  return { data: localizedData, currentKey, ancestorKeys, topMenuKey };
}
