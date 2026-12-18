import { t } from "@/utils/i18n";

/**
 * 字典文案国际化。
 *
 * 后端字典表存的是中文 label，前端在 `locales/*.ts` 里按
 * `dict.<dictType>.<dictValue>` 维护各语言文案：
 *   - 命中翻译：显示当前语言的文案；
 *   - 未命中：回退到接口返回的 dictLabel（保证新增字典项不会变成空白）。
 *
 * 这样新增模块/字典值时，只要补一条 locale 即可，不需要改数据库或组件。
 */
export function tDict(
  dictType: string,
  value?: string | number | null,
  fallback?: string
): string {
  if (value === undefined || value === null || value === "") {
    return fallback ?? "-";
  }
  const key = `dict.${dictType}.${value}`;
  const translated = t(key);
  return translated === key ? (fallback ?? String(value)) : translated;
}

/** 把 useDict 的 options 批量翻译成当前语言（用于 Select 下拉）。 */
export function localizeDictOptions(
  dictType: string,
  options: { label: string; value: string }[]
): { label: string; value: string }[] {
  return options.map((option) => ({
    ...option,
    label: tDict(dictType, option.value, option.label)
  }));
}
