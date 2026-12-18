/**
 * Semi Design 按需引入说明（重要）
 *
 * ===== 结论：本项目**不需要** babel-plugin-import =====
 *
 * 很多 Semi 教程会让你配 `babel-plugin-import`（或 vite-plugin-imp）：
 *
 *   plugins: [['import', { libraryName: '@douyinfe/semi-ui', libraryDirectory: 'lib/es' }]]
 *
 * 这条建议是给 **webpack + babel 的 CJS 环境**准备的 —— 那种环境下
 * `import { Button } from '@douyinfe/semi-ui'` 会把整个 index.js 全量拉进来。
 *
 * 本项目是 **Vite + Rollup + ESM**，走的是 package.json 里的 `module` 字段
 * （`lib/es/index.js`），是原生 ESM：
 *
 *   1. `@douyinfe/semi-ui` 的 package.json 里 `sideEffects` 只声明了
 *      `*.scss / *.css / lib/es/index.js`，即组件模块本身是"无副作用"的，
 *      Rollup 可以安全地把没用到的 export 摇掉（tree-shaking）；
 *   2. Rollup 的 tree-shaking 是**基于 ESM 静态分析**的，比 babel 插件
 *      的"字符串改写 import 路径"更精确，也不会有插件路径写错就静默失效的问题；
 *   3. 加 babel-plugin-import 反而会把它改写成 CJS 风格路径，
 *      破坏 Rollup 的静态分析，得不偿失（还可能让 Semi 样式重复注入）。
 *
 * 因此，Semi 的"按需引入"在本项目里靠两件事实现：
 *
 *   ① 始终用具名导入，不要 `import SemiUI from '@douyinfe/semi-ui'` 整体引入：
 *        ✅ import { Button, Table } from '@douyinfe/semi-ui';
 *        ❌ import * as SemiUI from '@douyinfe/semi-ui';  // 摇不掉
 *
 *   ② 次要页面的组件靠**路由懒加载**天然隔离（见 src/routes/router.tsx）。
 *      首屏只用到的 Semi 组件留在 vendor-semi chunk 里，
 *      其余页面的 Semi 组件跟随各自的页面 chunk，用到才下载。
 *
 * ===== 样式怎么办 =====
 * Semi 的样式由 Vite 在 import 组件时自动收集（`cssCodeSplit` 已开启），
 * 每个 chunk 会带上自己需要的 CSS，运行时由 __vitePreload 注入，
 * 不需要手工引入 `@douyinfe/semi-ui/dist/css/semi.min.css` 全量样式。
 *
 * ===== 体积特别大的组件，请配合组件级懒加载 =====
 *   · Table / Form 之外的图表（ECharts）、富文本（Monaco / TipTap）、
 *     长列表等，用 src/components/LazyLoad 包一层，
 *     让它们只在真正需要（进入视口 / 浏览器空闲 / 用户交互）时才下载。
 *   · 典型例子见 src/pages/Home/index.tsx（把 ECharts 从首屏踢出去）。
 */

export {};
