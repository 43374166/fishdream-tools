/**
 * qs 的本地类型声明。
 *
 * qs 本身未内置类型，node_modules 中也未安装 @types/qs，
 * 为保证 tsc 通过，这里只声明本项目实际用到的 API。
 *
 * ⚠️ 若要改用官方类型：先 `npm i -D @types/qs`，并**删除本文件**——
 * 两份 ambient 声明同时存在会因重复标识符而冲突。
 */
declare module 'qs' {
  export interface IStringifyOptions {
    /** 数组格式化方式 */
    arrayFormat?: 'indices' | 'brackets' | 'repeat' | 'comma';
    /** 是否对 key 排序 */
    sort?: (a: string, b: string) => number;
    /** 是否跳过 null 值 */
    skipNulls?: boolean;
    /** 是否使用点号表示嵌套对象 */
    allowDots?: boolean;
    /** 是否进行 URL 编码 */
    encode?: boolean;
  }

  export interface IParseOptions {
    /** 允许的最大嵌套深度 */
    depth?: number;
    /** 数组长度上限 */
    arrayLimit?: number;
    /** 是否允许点号表示嵌套对象 */
    allowDots?: boolean;
    /** 是否允许原型属性 */
    allowPrototypes?: boolean;
  }

  /** 将对象序列化为查询字符串 */
  export function stringify(value: unknown, options?: IStringifyOptions): string;

  /** 将查询字符串解析为对象 */
  export function parse(value: string, options?: IParseOptions): Record<string, unknown>;
}
