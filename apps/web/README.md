# 鱼梦工具

React + TypeScript + Vite 的后台框架与常用小工具集合，配套后端为 [`../fish-dream-go`](../fish-dream-go)（Gin + GORM + MySQL）。

## 技术栈

| 项 | 选型 |
|---|---|
| 框架 | React 18 + TypeScript 5.8 |
| 构建 | Vite 7（生产构建走 CDN 分包，见 `vite.config.ts`） |
| UI | Semi Design（`@douyinfe/semi-ui`） |
| 状态 | Redux Toolkit（`src/store`） |
| 路由 | React Router 7（`src/routes`） |
| 样式 | UnoCSS + SCSS |
| 编辑器 | Monaco（Markdown）、ECharts、Mermaid |
| 本地图像处理 | `@imgly/background-removal`（`isnet_fp16` + Worker + WebGPU 优先/CPU 回退）+ Canvas 2D |
| 公众号排版 | `juice`（复制时 CSS 内联）+ `dompurify`（白名单清洗）+ Clipboard API |

## 快速开始

```bash
npm install

# 开发（默认 8888 端口，接口代理到后端 8899）
npm run dev          # --mode dev，读 .env.dev
npm run dev:test     # --mode test
npm run dev:prod     # --mode prod

# 构建
npm run build        # --mode prod
npm run build:test
npm run build:dev

npm run typecheck    # tsc --noEmit
npm run lint         # eslint --fix
```

启动前请确认后端 `../fish-dream-go` 已在 `127.0.0.1:8899` 运行；`.env.dev` 的
`VITE_SERVICE_BASE_URL` / `VITE_APP_BASE_API` 决定代理目标（`src/common/apiPorxy.ts`）。
后端业务接口统一带 `/v1` 版本前缀（`routes.APIPrefix`），所以目标地址末尾要带 `/v1`
（例如 `https://api.fishdream.xyz:10443/v1`）；生产环境的 `/prod-api/**` 由 Nginx
归一化到 `/v1/**`（见 `nginx.conf`），前端业务代码无需感知版本号。

## 环境变量

| 文件 | 用途 |
|---|---|
| `.env` | 各环境共用（标题、成功码/登出码、sourcemap、代理日志等） |
| `.env.dev` / `.env.test` / `.env.prod` | 分环境覆盖：接口前缀、客户端 ID、接口加密与 RSA 密钥 |

全部变量声明见 `src/typings/vite-env.d.ts`；**业务代码只通过 `import.meta.env` 读取**。

`VITE_IMGLY_PUBLIC_PATH` 为可选项，用于把 `@imgly/background-removal` 的模型与
WASM 文件改为自建静态资源；不配置时使用该库的公开静态资源。模型资源只用于本地
推理，不会上传用户照片。

## 抠人九宫格

- 入口：`/gadgets/cutout-grid`（小工具 → 抠人九宫格）
- 原始图片、透明人物图层、预览和导出合成都留在浏览器本地；抠图优先在 Worker
  中通过 WebGPU 加速，不支持或异常时自动回退 CPU/WASM。
- 页面通过 `GET /me`、`POST /export/authorize`、`POST /export/confirm` 完成
  会员校验、授权、配额扣减和导出日志；请求体只包含导出元数据。
- 单张与九张模式共用唯一的 `composeRegion(ctx, sx, sy, sw, sh)` 合成入口。
- `worker.format` 必须保持 `iife` 以兼容上传切片 Worker；抠图 Worker 的动态依赖
  通过 `inlineDynamicImports` 内联，不能把全局 Worker 改成 ESM。

## 公众号 AI 排版

- 入口：`/wechat-article`（侧边栏 → 公众号 AI 排版）
- 页面把 AI 返回的结构化 `ArticleDoc` 用 class 模板渲染预览；点击复制时使用
  `juice` 临时内联、`dompurify` 白名单清洗并经后端二次校验，再写入 `text/html`
  与 `text/plain` 剪贴板。详细接口、mock 模式和验收步骤见根目录 `README.md`。
- 三栏布局：左侧 AI 辅助与主题模板，中间为所见即所得富文本编辑器，右侧为手机预览；
  素材库只在点击「插入图片」时以弹窗展示。

## 目录结构

```
src/
├── api/            # 按后端模块划分的请求函数（Auth / System / Order / License / Dashboard）
├── common/         # 构建期插件装配、dev 代理、路由空闲预取
├── components/     # 通用组件（FilePicker / IconPicker / MenuIcon / AvatarUpload / Table ...）
├── hooks/          # 通用 hooks（含 gsap 动画、表格封装）
├── Layout/         # 侧边/顶部/混合布局、通知面板、设置抽屉
├── locales/        # 中英文本
├── pages/          # 页面（自动路由，见下）
├── routes/         # 路由表、登录守卫、错误边界、懒加载封装
├── store/          # Redux Toolkit slices
├── typings/        # 全局类型声明（`Api.*` / `App.*` / `Env.*` / `CommonType.*`）
└── utils/          # 请求封装、上传（分片/秒传）、主题、加解密
build/              # 自定义 Vite 插件（CDN 注入、Monaco worker、chunk 清单、部署元数据）
scripts/            # 一键部署（构建 → 同步 OBS → 上传 index.html）
```

### 自动路由

除 `src/routes/router.tsx` 中手动接管的页面外，`src/pages/**/index.tsx` 会被
`src/routes/autoPages.ts` 自动注册为 `/{kebab-case}` 路由（新增页面目录即生效）。
需要手动接管时，把目录相对路径加进 `autoPages.ts` 的 `MANUAL_PAGES`。

## 国际化（i18n）

界面文案统一放 `src/locales/zh-CN.ts` / `en-US.ts`，`en-US.ts` 用
`DeepString<typeof zhCN>` 约束结构，**少一个 key 就编译不过**。

| 文案类型 | 写法 | 说明 |
|---|---|---|
| 普通界面文案 | `t('operationLog.columns.time')` | 组件内用 `const { t } = useI18n()`，切换语言自动重渲染 |
| 菜单名称 | `menu.<component>` | 后端 `sys_menu.name` 是中文，`translateMenuName()` 按 component 查翻译；查不到回退数据库名称 |
| 字典文案 | `dict.<dictType>.<value>` | 后端字典只存中文 `dictLabel`，`tDict()` 按「类型 + 键值」翻译；查不到回退 `dictLabel` |

新增字典项 / 业务模块时：数据库补字典数据 → 在 `locales` 两种语言各补一条 `dict`
文案即可，组件不用改。

⚠️ 表格列只在挂载时创建一次（`useTable` 内部 `useState`），语言切换后不会自动更新，
需要在 locale 变化时调用 `reloadColumns()`，参考
`src/pages/System/OperationLog/index.tsx`。

## 新增一个页面

1. 新建 `src/pages/Demo/index.tsx` 并默认导出组件；
2. 顶层路由自动生效于 `/demo`（已登录后可见）；
3. 需要在侧边栏出现：在「系统管理 → 菜单管理」新增菜单，`component` 填目录名 `Demo`，
   `url` 填 `/demo`，并给角色授权对应 `perms`。

## 部署

见 [`DEPLOY.md`](DEPLOY.md)。`npm run deploy` 会读取 `dist/deploy-meta.json`
（由 `build/plugin-deploy-meta.ts` 生成）把 JS/CSS 同步到 OBS/CDN，
只把 `index.html` 留在服务器上。
