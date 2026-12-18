import type { TreeNodeData } from "@douyinfe/semi-ui/lib/es/tree";

/**
 * 角色「菜单权限」树的纯数据工具集。
 *
 * 这里刻意不放 React / 请求逻辑：树的构造、回显取值与响应归一化都是纯数据变换，
 * 独立出来既好读，也方便单测。
 *
 * 三个必须守住的约定（Semi Tree 的行为细节，写错了就会「树是空的 / 勾选不回显」）：
 *
 * 1. **key/value 一律用字符串**。Semi 内部用 `key in keyEntities` 反查实体，
 *    keyEntities 的键是对象键（字符串）。传 number 时 `Number(id) in {'3': ...}`
 *    虽然靠隐式转换能命中，但 `value` 与 `onChange` 返回的 key 会类型不一致，
 *    回写表单时容易漏；统一成字符串最稳。
 * 2. **回显值只给「整棵子树都被选中」的节点**。后端返回的 checkedKeys 是
 *    「选中项 + 全部下级」的闭包，如果整包丢给 Tree，父节点会被当成 checked，
 *    半选的父节点则会被错误地画成全选（叶子反而没勾上）。
 * 3. **onChange 拿到的就是回写值**。`leafOnly` 只影响面板展示与 onChange 的取值，
 *    后端拿到叶子后会用 menuClosure 自动补齐祖先，所以提交叶子是安全的。
 */

/** 菜单节点（接口返回的树节点） */
export type RoleMenuNode = Api.System.Menu;

/** 角色菜单权限面板里的单个节点 */
export interface RoleMenuTreeOption extends TreeNodeData {
  /** 一律用 id 的字符串形式，保证 value === key */
  key: string;
  value: string;
  label: string;
  children?: RoleMenuTreeOption[];
  /** 原始菜单字段（渲染标签时需要判断类型 / 是否隐藏 / 是否有子菜单） */
  menu: RoleMenuNode;
}

/** 菜单类型：C 目录、M 菜单、B 按钮（与后端 dto.go、字典 sys_menu_type 一致） */
export const ROLE_MENU_TYPE_DIR = "C";
export const ROLE_MENU_TYPE_BUTTON = "B";

/** 接口返回的菜单树可能被包在 data / rows 里（后端菜单接口两个键都返回），这里统一取出数组 */
export const toMenuList = (payload: unknown): RoleMenuNode[] => {
  if (Array.isArray(payload)) return payload as RoleMenuNode[];
  if (!payload || typeof payload !== "object") return [];

  const record = payload as Record<string, unknown>;
  const candidates = [record.data, record.rows];
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate as RoleMenuNode[];
  }
  return [];
};

/** 转成 Semi Tree 需要的结构（key === value === String(id)） */
export const buildRoleMenuTreeData = (
  menus: RoleMenuNode[] = []
): RoleMenuTreeOption[] =>
  menus.map((menu) => {
    const children = buildRoleMenuTreeData(menu.children ?? []);
    return {
      key: String(menu.id),
      value: String(menu.id),
      label: String(menu.name ?? ""),
      ...(children.length ? { children } : {}),
      menu,
    };
  });

/**
 * 判断一棵子树是否「整棵都被选中」。
 *
 * 没有子节点时退化为「自身是否被选中」；有子节点时要求自身与全部子节点都满足，
 * 这样半选的父节点不会被返回，Tree 才能正确画出半选状态。
 */
export const isRoleMenuFullySelected = (
  node: RoleMenuTreeOption,
  checkedIds: ReadonlySet<string>
): boolean => {
  if (!checkedIds.has(String(node.menu.id))) return false;
  const children = node.children ?? [];
  if (children.length === 0) return true;
  return children.every((child) => isRoleMenuFullySelected(child, checkedIds));
};

/**
 * 由角色已有权限（闭包）算出 Tree 的 value。
 *
 * 传进来的 id 可能是 number / string 混用（后端 JSON 是 number），统一按字符串比对。
 */
export const toRoleMenuTreeValue = (
  treeData: RoleMenuTreeOption[],
  checkedIds: readonly CommonType.IdType[] | null | undefined
): string[] => {
  const checked = new Set(
    (checkedIds ?? [])
      .filter((id) => id !== null && id !== undefined && String(id) !== "")
      .map((id) => String(id))
  );
  if (checked.size === 0) return [];

  const value: string[] = [];
  const walk = (nodes: RoleMenuTreeOption[]) => {
    nodes.forEach((node) => {
      if (isRoleMenuFullySelected(node, checked)) {
        value.push(node.key);
        return; // 父节点已整棵选中，子节点不必再进 value（Semi 会自动带上）
      }
      walk(node.children ?? []);
    });
  };
  walk(treeData);
  return value;
};

/** 收集树里全部节点的 key（全部展开用） */
export const collectRoleMenuTreeKeys = (
  nodes: RoleMenuTreeOption[]
): string[] => nodes.flatMap((node) => [node.key, ...collectRoleMenuTreeKeys(node.children ?? [])]);
