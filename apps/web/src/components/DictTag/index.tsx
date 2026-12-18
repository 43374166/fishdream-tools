import React from "react";
import { useSelector } from "react-redux";
import { Tag } from "@douyinfe/semi-ui";
import type { RootState } from "@/store/store";
import { useI18n } from "@/utils/i18n";
import { tDict } from "@/utils/dictI18n";

interface Props {
  /** 字典类型，如 sys_oper_module */
  dictType: string;
  /** 字典键值 */
  value?: string | number | null;
  /** true 渲染为 Tag，false 只渲染文字 */
  tag?: boolean;
  /** 查不到字典项时的兜底（默认显示原始值） */
  fallback?: React.ReactNode;
  size?: "small" | "default" | "large";
}

/**
 * 字典标签：根据 redux 里缓存的字典数据把 value 翻译成 label。
 *
 * 文案优先级：locales 里的 dict 翻译 > 后端 dictLabel > fallback/原始值。
 * 组件同时订阅字典缓存和当前语言，两者任一变化都会重新渲染。
 */
const DictTag: React.FC<Props> = ({ dictType, value, tag = true, fallback, size = "small" }) => {
  // locale 仅用于触发语言切换后的重渲染（tDict 内部读取 store 当前语言）
  useI18n();
  const list = useSelector((state: RootState) => state.dict.dictData[dictType]) ?? [];

  const key = value === undefined || value === null ? "" : String(value);
  const item = list.find((dict) => String(dict.dictValue) === key);
  const fallbackText =
    item?.dictLabel ?? (fallback !== undefined ? String(fallback) : key || "-");

  const label = tDict(dictType, key, fallbackText);
  if (!tag) return <span>{label}</span>;

  return (
    <Tag size={size} color={(item?.listClass || "white") as never}>
      {label}
    </Tag>
  );
};

export default DictTag;
