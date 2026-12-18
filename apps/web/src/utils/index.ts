/**
 * 工具函数统一出口（barrel）。
 *
 * ⚠️ 千万不要在这里 `export * from './monaco-loader'`。
 *
 * monaco-loader.ts 顶部是 `import * as monaco from 'monaco-editor'`，
 * 而 monaco-editor 有模块级副作用（注册语言/tokenizer），Rollup 无法安全摇掉。
 * 一旦它出现在这个 barrel 里，**任何** `import { x } from '@/utils'` 的模块
 * （例如位于首屏依赖链上的 Layout/Header）都会把整个 Monaco（数 MB）
 * 拖进首屏包 —— 首屏体积会直接爆炸。
 *
 * 需要 Monaco 相关能力的模块请直接引用具体路径：
 *   import { defineEditorThemes } from '@/utils/monaco-loader';
 */
export * from './crypto';
export * from './service';
export * from './theme';
export * from './jwt';
export * from './common';
