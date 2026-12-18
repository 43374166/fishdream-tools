/**
 * 后端列表响应在不同模块间存在两种形状：
 *   1. { rows, total }
 *   2. { data: { rows, total } }
 * 这里统一成一种，避免每个页面各写一遍。
 */
export function unwrapList<T>(payload: any): { rows: T[]; total: number } {
  if (!payload) return { rows: [], total: 0 };
  if (Array.isArray(payload)) {
    return { rows: payload as T[], total: payload.length };
  }
  if (Array.isArray(payload.rows)) {
    return {
      rows: payload.rows as T[],
      total: Number(payload.total ?? payload.rows.length) || 0,
    };
  }
  if (payload.data) return unwrapList<T>(payload.data);
  return { rows: [], total: 0 };
}

/** 把逗号分隔的员工 ID 转成 number[] */
export function parseEmployeeIds(raw?: string | null): number[] {
  if (!raw) return [];
  return String(raw)
    .split(/[,，\s;]+/)
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item) && item > 0);
}

/** 员工 ID 数组转后端约定的逗号分隔字符串 */
export function joinEmployeeIds(ids?: Array<string | number> | null): string {
  if (!ids?.length) return "";
  return Array.from(new Set(ids.map(Number).filter((id) => id > 0))).join(",");
}

/** 安全截断文本 */
export function truncate(text?: string | null, max = 40): string {
  if (!text) return "";
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** 数字补零：7 -> 07 */
export function padNo(no: number): string {
  return String(no).padStart(2, "0");
}

/** 生成复制订单时建议的订单编号（保持原编号语义，追加副本标记） */
export function suggestCopyOrderNo(orderNo?: string): string {
  const base = (orderNo || "").trim();
  if (!base) return "";
  const suffix = "-副本";
  const maxBaseLength = 255 - suffix.length;
  const trimmed = base.length > maxBaseLength ? base.slice(0, maxBaseLength) : base;
  return `${trimmed}${suffix}`;
}

/** 手机号脱敏（人员卡片展示用） */
export function maskPhone(phone?: string): string {
  if (!phone) return "";
  return phone.replace(/^(\d{3})\d{4}(\d{4})$/, "$1****$2");
}
