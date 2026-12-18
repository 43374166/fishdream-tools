// src/utils/objectExtensions.ts
interface ChangeTypeOptions {
  defaultValue?: any;
  separator?: string;
  createPath?: boolean;
}

// 核心类型转换逻辑
function convertValue(value: any, targetType: string, options: ChangeTypeOptions = {}): any {
  switch (targetType.toLowerCase()) {
    case 'string':
      return String(value !== undefined ? value : '');

    case 'number':
      { const num = Number(value);
      return isNaN(num) ? (options.defaultValue || 0) : num; }

    case 'int':
    case 'integer':
      { const intVal = parseInt(value);
      return isNaN(intVal) ? (options.defaultValue || 0) : intVal; }

    case 'float':
      { const floatVal = parseFloat(value);
      return isNaN(floatVal) ? (options.defaultValue || 0) : floatVal; }

    case 'boolean':
      if (typeof value === 'boolean') return value;
      if (value === 'true' || value === '1' || value === 1) return true;
      if (value === 'false' || value === '0' || value === 0) return false;
      return Boolean(value);

    case 'array':
      if (Array.isArray(value)) return value;
      if (typeof value === 'string' && options.separator) {
        return value.split(options.separator).map(item => item.trim());
      }
      return value !== undefined ? [value] : [];

    case 'object':
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        return value;
      }
      return { value };

    case 'date':
      { const date = new Date(value);
      return isNaN(date.getTime()) ? (options.defaultValue || new Date()) : date; }

    default:
      console.warn(`不支持的类型: ${targetType}`);
      return value;
  }
}

// 设置字段值的核心方法
function setFieldValue(obj: any, fieldPath: string, value: any, options: ChangeTypeOptions = {}) {
  const keys = fieldPath.split('.');
  let current = obj;

  // 导航到目标字段的父级对象
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (current[key] === undefined || current[key] === null) {
      if (options.createPath !== false) {
        current[key] = {};
      } else {
        console.warn(`路径 ${keys.slice(0, i + 1).join('.')} 不存在`);
        return;
      }
    }
    current = current[key];
  }

  const finalKey = keys[keys.length - 1];
  current[finalKey] = value;
}

// 获取字段值的核心方法
function getFieldValue(obj: any, fieldPath: string): any {
  const keys = fieldPath.split('.');
  let current = obj;

  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (current === undefined || current === null || typeof current !== 'object') {
      return undefined;
    }
    current = current[key];
  }

  return current;
}

// 实现 changeType 方法
if (!Object.prototype.changeType) {
  Object.defineProperty(Object.prototype, 'changeType', {
    value: function (this: any, fieldPath: string | string[], targetType: string, options: ChangeTypeOptions = {}) {
      // 统一处理为数组
      const fieldPaths = Array.isArray(fieldPath) ? fieldPath : [fieldPath];

      fieldPaths.forEach(path => {
        const currentValue = getFieldValue(this, path);
        const convertedValue = convertValue(currentValue, targetType, options);
        setFieldValue(this, path, convertedValue, options);
      });

      return this;
    },
    writable: true,
    configurable: true,
    enumerable: false
  });
}

// 保持 changeTypes 方法用于兼容
if (!Object.prototype.changeTypes) {
  Object.defineProperty(Object.prototype, 'changeTypes', {
    value: function (this: any, typeMap: Record<string, string | { type: string; options?: ChangeTypeOptions }>) {
      Object.entries(typeMap).forEach(([fieldPath, config]) => {
        if (typeof config === 'string') {
          this.changeType(fieldPath, config);
        } else {
          this.changeType(fieldPath, config.type, config.options);
        }
      });
      return this;
    },
    writable: true,
    configurable: true,
    enumerable: false
  });
}
