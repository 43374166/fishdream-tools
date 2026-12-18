import { matchPath } from "react-router-dom";
import { t } from "@/utils/i18n";

export const HOME_KEY = "Home";
export const HOME_URL = "/";

/**
 * 菜单名称国际化。
 *
 * 后端 sys_menu.name 存的是中文，前端按 component（即 itemKey）在
 * locales 的 `menu.<component>` 里查当前语言文案；查不到时沿用后端名称，
 * 保证新增菜单不会变成空白。
 */
export function translateMenuName(itemKey: string | undefined, fallback: string): string {
  if (!itemKey) return fallback;
  const key = `menu.${itemKey}`;
  const text = t(key);
  return text === key ? fallback : text;
}

/**
 * 根据当前 pathname 与 url -> itemKey 映射，反查选中的菜单 key。
 * 先精确匹配；再前缀匹配，保证 /factory-orders/:orderId 这类动态详情页
 * 能归属到 /factory-orders 的菜单项上。
 */
export function findSelectedKey(
  pathname: string,
  urlByKey: Record<string, string>
): string {
  const entries = Object.entries(urlByKey)
    .filter(([url]) => url !== HOME_URL)
    .sort((a, b) => b[0].length - a[0].length);

  // 精确匹配优先
  for (const [key, url] of entries) {
    if (matchPath({ path: url, end: true }, pathname)) {
      return key;
    }
  }

  // 前缀匹配兜底（详情页归属到列表菜单项）
  for (const [key, url] of entries) {
    if (matchPath({ path: url, end: false }, pathname)) {
      return key;
    }
  }

  return HOME_KEY;
}

/**
 * 从叶子节点向上回溯父级链，用于展开选中项所在的子菜单
 * （如 /system/dept 需要自动展开 System 子菜单）。
 */
export function getAncestorKeys(
  key: string,
  parentByKey: Record<string, string>
): string[] {
  const chain: string[] = [];
  let current = parentByKey[key];

  while (current && !chain.includes(current)) {
    chain.unshift(current);
    current = parentByKey[current];
  }

  return chain;
}
