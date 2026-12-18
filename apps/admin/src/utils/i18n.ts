// i18n 工具：轻量国际化（中/英），组件内用 useI18n 订阅更新，非组件用 t()
import { useSelector } from "react-redux";
import { store, RootState } from "@/store/store";
import { messages } from "@/locales";

/**
 * 翻译函数（非组件场景直接调用，读取 store 当前语言）
 * @param key 点分路径，如 'settings.themeMode'
 * @param params 占位参数，替换 {name}
 */
export function t(key: string, params?: Record<string, string | number>): string {
  const locale = store.getState().locale.locale;
  const dict: Record<string, unknown> = (messages[locale] ?? messages["zh-CN"]) as unknown as Record<string, unknown>;

  let value: unknown = dict;
  for (const part of key.split(".")) {
    if (value && typeof value === "object") {
      value = (value as Record<string, unknown>)[part];
    } else {
      value = undefined;
      break;
    }
  }

  if (typeof value !== "string") return key;

  if (!params) return value;
  return value.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

/**
 * 组件内翻译 hook：订阅语言变化，切换语言自动重渲染
 */
export function useI18n() {
  const locale = useSelector((state: RootState) => state.locale.locale);
  return { locale, t };
}
