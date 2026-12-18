import type { TreeNodeData } from "@douyinfe/semi-ui/lib/es/tree";

/**
 * 菜单树的纯函数工具集。
 *
 * 这里刻意不放任何 React / 请求逻辑：菜单管理的「统计后代」「数据体检」「搜索过滤」
 * 都是纯数据变换，独立出来既好读，也方便单测。
 */

/** 菜单节点（菜单接口返回的树节点） */
export type MenuNode = Api.System.Menu;

/** 供 Semi Tree 使用的节点：key/label 由 Semi 消费，其余业务字段原样挂在节点上，
 *  这样 onSelect 回调里可以直接拿到整行数据，不必再按 key 反查一遍。 */
export interface MenuTreeNode extends TreeNodeData {
  /** Semi Tree 的节点 key（用 id 的字符串形式，component 会重名所以不能当 key） */
  key: string;
  id: CommonType.IdType;
  name: string;
  type: string;
  parentId?: CommonType.IdType;
  icon?: string;
  url?: string;
  component?: string;
  perms?: string;
  status?: number;
  isShow?: number;
  orderNum?: number;
  remark?: string;
  createTime?: string;
  updateTime?: string;
  children?: MenuTreeNode[];
}

/** 菜单类型：C 目录、M 菜单、B 按钮（与后端 dto.go / 字典 sys_menu_type 一致） */
export const MENU_TYPE_DIR = "C";
export const MENU_TYPE_MENU = "M";

/** 转成 Semi Tree 需要的结构（key 必须用 id：component 会重复，拿它当 key 会串选中态） */
export const buildMenuTreeNodes = (menus: MenuNode[] = []): MenuTreeNode[] =>
  menus.map((menu) => ({
    key: String(menu.id),
    label: menu.name,
    ...menu,
    children: menu.children?.length ? buildMenuTreeNodes(menu.children) : undefined,
  }));

/** 深度优先拉平（保留层级，便于展示「二级 / 三级」这类位置信息） */
export const flattenMenuTree = (
  menus: MenuNode[] = [],
  level = 1
): { node: MenuNode; level: number }[] => {
  const result: { node: MenuNode; level: number }[] = [];
  menus.forEach((menu) => {
    result.push({ node: menu, level });
    if (menu.children?.length) {
      result.push(...flattenMenuTree(menu.children, level + 1));
    }
  });
  return result;
};

/** 按 id 在树里查节点（含任意层级） */
export const findMenuById = (
  menus: MenuNode[] = [],
  id?: CommonType.IdType | null
): MenuNode | null => {
  if (id === null || id === undefined) return null;
  for (const menu of menus) {
    if (String(menu.id) === String(id)) return menu;
    const hit = findMenuById(menu.children, id);
    if (hit) return hit;
  }
  return null;
};

/** 全部后代数量（不含自身），用于删除前的级联影响提示 */
export const countMenuDescendants = (menu?: MenuNode | null): number => {
  if (!menu?.children?.length) return 0;
  return menu.children.reduce(
    (total, child) => total + 1 + countMenuDescendants(child),
    0
  );
};

/**
 * 自身 + 全部后代的 id。
 * 编辑时用来禁用「父级菜单」下拉里的非法选项：把菜单挂到自己或自己的后代下面会成环，
 * 后端会拒绝（internal/menu/service.go 的 Update），前端应当提前挡掉而不是等报错。
 */
export const collectMenuSubtreeIds = (
  menu?: MenuNode | null
): CommonType.IdType[] => {
  if (!menu) return [];
  return [menu.id, ...(menu.children ?? []).flatMap((child) => collectMenuSubtreeIds(child))];
};

export type MenuIssueType =
  | "component-empty"
  | "component-duplicate"
  | "dir-empty"
  | "menu-no-url";

export interface MenuIssue {
  /** 出问题的菜单 id（点一下可以跳到该节点） */
  id: CommonType.IdType;
  name: string;
  type: MenuIssueType;
  message: string;
}

/**
 * 数据体检。
 *
 * 为什么需要：侧边栏（Layout/useUserMenu.tsx）把 `component` 当成导航项的唯一 key，
 * 把 `url` 当成跳转地址 —— 这两处一旦是空值或重复值，导航会串菜单或点不动，
 * 但页面本身不会有任何报错，属于最难排查的一类问题，所以在这里主动暴露。
 */
export const findMenuIssues = (menus: MenuNode[] = []): MenuIssue[] => {
  const issues: MenuIssue[] = [];
  const flat = flattenMenuTree(menus);

  const componentIndex = new Map<string, MenuNode[]>();
  flat.forEach(({ node }) => {
    const component = (node.component ?? "").trim();
    if (!component) {
      issues.push({
        id: node.id,
        name: node.name,
        type: "component-empty",
        message: "缺少组件名（侧边栏靠它定位菜单，建议补一个唯一标识）",
      });
    } else {
      const list = componentIndex.get(component) ?? [];
      list.push(node);
      componentIndex.set(component, list);
    }

    if (node.type === MENU_TYPE_DIR && !node.children?.length) {
      issues.push({
        id: node.id,
        name: node.name,
        type: "dir-empty",
        message: "目录下没有任何子菜单，侧边栏会出现点不动的空目录",
      });
    }

    // 只有「菜单」必须带路由地址；目录靠子菜单跳转，按钮不参与导航
    if (node.type === MENU_TYPE_MENU && !(node.url ?? "").trim()) {
      issues.push({
        id: node.id,
        name: node.name,
        type: "menu-no-url",
        message: "菜单缺少路由地址，侧边栏点击后不会跳转",
      });
    }
  });

  componentIndex.forEach((list, component) => {
    if (list.length <= 1) return;
    list.forEach((node) => {
      issues.push({
        id: node.id,
        name: node.name,
        type: "component-duplicate",
        message: `组件名「${component}」被 ${list.length} 个菜单共用，侧边栏会串选中态`,
      });
    });
  });

  return issues;
};

/** 节点是否命中关键字（名称 / 路由 / 组件 / 权限标识） */
const matchMenu = (node: MenuTreeNode, keyword: string): boolean => {
  const target = [node.name, node.url, node.component, node.perms]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return target.includes(keyword);
};

/**
 * 搜索过滤：命中的节点保留，并为它保留整条祖先链（否则子节点匹配了却没有父节点可挂）。
 */
export const filterMenuTreeNodes = (
  nodes: MenuTreeNode[],
  rawKeyword: string
): MenuTreeNode[] => {
  const keyword = rawKeyword.trim().toLowerCase();
  if (!keyword) return nodes;

  const walk = (list: MenuTreeNode[]): MenuTreeNode[] =>
    list.reduce<MenuTreeNode[]>((acc, node) => {
      const children = walk(node.children ?? []);
      if (matchMenu(node, keyword) || children.length > 0) {
        acc.push({ ...node, children: children.length ? children : node.children });
      }
      return acc;
    }, []);

  return walk(nodes);
};

/** 收集树里全部节点的 key（展开全部用） */
export const collectMenuTreeKeys = (nodes: MenuTreeNode[]): string[] =>
  nodes.flatMap((node) => [node.key, ...collectMenuTreeKeys(node.children ?? [])]);
