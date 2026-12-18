// global.d.ts 或 window.d.ts
export {}; // 确保这是模块

declare global {
  interface Window {
    setMode: (mode: string) => void; // 根据实际函数签名调整
  }

  interface Object {
    /**
     * 改变字段类型 - 支持单个字段或批量字段
     * @param fieldPath 字段路径（字符串）或字段路径数组
     * @param targetType 目标类型
     * @param options 配置选项
     */
    changeType(
      fieldPath: string | string[],
      targetType: ChangeFieldType,
      options?: ChangeTypeOptions
    ): this;

    /**
     * 批量改变字段类型（旧版兼容）
     * @param typeMap 类型映射表
     */
    changeTypes(typeMap: Record<string, string | ChangeTypeConfig>): this;
  }

  type ChangeFieldType = 'string' | 'number' | 'boolean' | 'array' | 'object' | 'int' | 'float' | 'date';

  interface ChangeTypeOptions {
    defaultValue?: any;
    separator?: string;
    createPath?: boolean;
  }

  interface ChangeTypeConfig {
    type: ChangeFieldType;
    options?: ChangeTypeOptions;
  }
}
