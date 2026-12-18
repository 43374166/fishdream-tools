/**
 * 用户菜单缓存的失效通知（极简事件总线）。
 *
 * 为什么单独放一个文件：请求拦截器（utils/request）需要在「登录态失效 / 退出登录」
 * 时清掉菜单缓存，但它**不能**直接 import `@/Layout/useUserMenu` —— 那会形成
 *
 *     utils/request → Layout/useUserMenu → api/System → utils/request
 *
 * 的循环依赖：ESM 下谁先被求值取决于入口顺序，容易出现「某一边拿到 undefined」
 * 这类只在特定加载顺序下复现的问题。
 *
 * 这里放一个不依赖任何业务模块的注册表：
 *   - useUserMenu 挂载时注册「清缓存」实现；
 *   - utils/request 只 import 本文件并调用 invalidateUserMenuCache()。
 *
 * 依赖方向因此是单向的：两边 → menuCache（叶子模块），彼此不认识。
 */

type Invalidator = () => void;

let invalidator: Invalidator | null = null;

/** 注册 / 注销清缓存实现（传 null 表示注销） */
export const registerUserMenuInvalidator = (fn: Invalidator | null) => {
  invalidator = fn;
};

/** 清空用户菜单缓存；未注册（如登录页还没挂载 Layout）时是空操作 */
export const invalidateUserMenuCache = () => {
  invalidator?.();
};
