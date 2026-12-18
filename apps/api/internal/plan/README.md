# 故事感拍照策划模块（photo_plan）

该模块增量集成在现有 `yumeng-tools` 项目中，不替换原有用户、认证、会员、AI 配置、文件存储与前端布局。

## 功能入口

- 登录后工作台：`/photo-plan`
- 分享页：`/s/:token`
  - `readToken` 进入只读分享
  - `collabToken` 进入共创模式
- 后端认证接口前缀：`/v1/api/plan/**`，前端经 `/prod-api` 调用
- 后端公开分享接口前缀：`/v1/api/share/**`

## 代码边界

后端：

- `model.go`：`ProjectDoc`、数据库记录、接口 DTO
- `actions.go`：12 类内置动作库枚举，AI 输出只允许使用库中的 id/名称
- `prompt.go`：两阶段系统提示词与严格 JSON 解码
- `schema.go`：枚举/绑定/张数/景别/焦段校验、只读脱敏、共创过滤、三方合并
- `service.go`：两阶段 AI 生成、模板降级、会员额度计算
- `persistence.go`：所有者项目 CRUD、参考图上传/删除、分享配置
- `storage.go`：复用共享存储上传参考图；对象存储不可用时回落 `uploads/photo-plan/`
- `share.go`：随机 token 生成与哈希、权限与有效期校验、乐观锁
- `handler.go` / `routes.go`：Gin HTTP 层
- `plan_test.go`：schema、动作库、脱敏、冲突合并、token 与来源 URL 单测

前端：

- `apps/web/src/pages/PhotoPlan/index.tsx`：生成表单、项目列表、项目打开与离线恢复
- `PlanWorkspace.tsx`：三视图工作台、自动保存、IndexedDB 队列、冲突处理
- `usePhotoPlanTheme.ts` + `components/PlanPalettePicker.tsx`：平台仅控制明暗模式，模块提供 7 套可持久化“文字配色”
- `types.ts` / `schema.ts`：与后端一致的 `ProjectDoc` 类型与 zod 校验
- `actionLibrary.ts`：前端动作库（与后端枚举一致）
- `prompt` 对应文件：后端 `prompt.go`
- `template.ts`：前端模板兜底
- `views/ScriptView.tsx`：剧本视图
- `views/StoryboardView.tsx`：故事板/接触印相视图
- `views/FieldView.tsx`：现场视图
- `components/ShareDialog.tsx`：二维码与链接
- `components/ShotEditorModal.tsx`：镜头新增/编辑
- `components/ProjectSettingsModal.tsx` / `RoleEditorModal.tsx` / `SceneEditorModal.tsx`：项目主题、角色卡、场景完整编辑
- `offlineStore.ts`：IndexedDB（项目 JSON、参考图 Blob、待同步修改）
- `pwa.ts` + `public/plan-sw.js`：只拦截 `/photo-plan` 与 `/s/*` 导航的离线缓存

集成点：

- `apps/api/internal/routes/routes.go`：注册认证与公开分享路由
- `apps/api/internal/bootstrap/database.go`：迁移两张表并幂等补菜单
- `apps/web/src/routes/router.tsx`：注册 `/photo-plan`、`/s/:token`
- `apps/web/src/Layout/*`、`src/locales/*`：菜单与中英文文案
- `apps/web/nginx-tools.conf`：Service Worker/manifest 不做强缓存

## 数据模型

`ProjectDoc` 保存在 `photo_plan_projects.doc_json`，结构包含：

- 项目元数据：`title`、`theme`、`storyPremise`、`mood`、`colorPalette`、`duration`、`lightPlan`
- 角色：`Role[]`（身份、弧线、服装、道具、情绪节拍）
- 场景：`Scene[]`（地点、时间、天气、光线、故事节拍、`shotIds`）
- 镜头：`Shot[]`（必须绑定 `roleId` + `sceneId`，景别/角度/焦段/动作/张数）
- 参考图：`assets`（只接受服务端上传返回的对象）
- 分享：`share`（响应中默认清空；token 只保存在哈希字段中）

## 两阶段 AI 数据流

1. 前端提交主题、人数、时长、场景偏好、情绪、服装、道具和可自由输入的拍摄风格到 `POST /api/plan/generate`。
2. 后端读取现有 `ai.SettingsService` 运行配置（环境变量或后台加密配置），密钥不下发前端。
3. 第一阶段生成 `title/storyPremise/mood/colorPalette/duration/lightPlan/roles/scenes`。
4. 校验故事骨架后，第二阶段结合动作库生成 `{ shots: [...] }`。
5. 后端严格校验：JSON 对象、无 Markdown、字段齐全、动作库、枚举、角色/场景绑定、count 2–5、每场景至少一个镜头。
6. 后端失败会自动重试一次；仍失败或未配置 Key 时降级为同结构模板，响应中返回 `fallback: true` 和 `warning`。
7. 前端收到响应后再用 zod 校验；仍不合法时用前端模板创建项目并提示用户。

## 分享与权限

- 每次 `POST /api/plan/:id/share` 都重新生成两个 32 字节随机 token，旧链接立即失效。
- 数据库仅保存 SHA-256 哈希，不保存明文 token。
- `expiresAt` 使用 Unix 秒；0 表示永久有效。
- `GET /api/share/:token`：
  - `readToken` 返回只读文档；默认把参考图地址降级为缩略图，且不暴露所有者 id/token 哈希
  - `collabToken` 返回完整文档与 `permission: collaborate`
- `PUT /api/share/:token/plan`：
  - `readToken` 返回 403
  - 过期返回业务码 410
  - 允许修改项目设定、角色卡、场景与镜头；资产与分享配置仍由服务端托管
  - 提交携带 `baseRevision`；版本不一致先返回 409 + 服务器最新数据
  - 用户选择 `merge` 时按 `baseProject` 对项目设定、角色、场景、镜头做三方合并；选择 `overwrite` 时覆盖

没有评论、批注、投票接口或入口。

## 离线策略

- 每次项目变更立即写入 IndexedDB `snapshots`，并写 `mutations` 待同步队列。
- 现场视图 `+1`、勾选完成均先更新本地，再 950ms 防抖提交。
- 断网时状态显示“离线使用 · 本地已保存”；恢复网络会触发同步。
- 同一浏览器多标签/多共创者冲突时保留本地修改并弹出“合并 / 覆盖 / 放弃本地”。
- 工作台支持沉浸模式：隐藏平台顶栏、侧栏、页脚与模块工作栏，只保留“显示导航”浮动按钮；手机端可随时恢复。
- 参考图在浏览器端压缩为最大 1600px 原图与 480px 缩略图，上传后按 URL 缓存 Blob 到 IndexedDB。
- `plan-sw.js` 网络优先缓存 `/index.html`，并缓存脚本/样式/字体/图片；只处理 `/photo-plan` 与 `/s/*` 导航，不影响其他页面。

## 会员与配额

复用 `membership.Service.Status`，不新增冲突会员体系：

- 会员/超管：AI 生成次数与项目数不限
- 免费：每月 30 次 AI 生成、最多 50 个项目
- AI 未配置或本月免费 AI 次数耗尽时，仍可用本地模板生成，不扣 AI 次数
- 模板兜底不记入当月 AI 次数；AI 调用失败记录 `fallback`，也不扣次数

## 配置

不新增外部云服务。沿用：

- `DEEPSEEK_API_KEY` / `DEEPSEEK_BASE_URL` / `DEEPSEEK_MODEL` 或后台 AI 配置
- 现有 `Upload` / OBS 存储抽象（参考图对象前缀 `photo-plan/`）
- 若现有 OBS 凭据不可用，参考图自动回落到 `UPLOAD_DIR/photo-plan/`，由既有 `/uploads/` 静态路由提供；项目删除时会同时清理本地文件或 OBS 对象
- 现有 MySQL `fd_website` 数据库

生产库若关闭 AutoMigrate，先执行 `apps/api/sql/photo_plan.sql`。

## 验收步骤

1. 登录工具站，进入“故事感拍照策划”。
2. 输入“JK 校园”，填写人数、时长、场景偏好与情绪，点击“生成拍摄剧本”。
3. 检查角色卡、场景序列、镜头清单；每个镜头都显示景别、焦段、角度、动作、情绪、张数与备注。
4. 在剧本视图新增/编辑/删除镜头，改张数，拖拽或箭头调整顺序，并等待“已同步”。
   - 同时可修改项目标题、故事、风格、光线、情绪与色板。
   - 角色卡和场景可新增、编辑、删除；删除时会自动把关联镜头转到其他角色或场景。
5. 切换到故事板视图，检查每格底部 `#编号 · 焦段 · 景别 · 张数` 与悬停姿势要点。
6. 点击“分享 / 二维码”，设置有效期与是否允许只读查看原图，生成后分别下载 PNG/SVG。
7. 匿名打开只读链接：可切换三种视图；看不到编辑、新增、删除、张数、+1/勾选入口；用只读 token 调 PUT 应返回 403。
8. 无痕窗口打开共创链接，输入昵称：可新增/删除/编辑镜头、调顺序、改张数、勾选完成；刷新后修改仍在。
9. 两个共创窗口同时修改同一项目，后保存者应看到冲突弹窗，可合并或覆盖。
10. 打开共创或只读链接后切到现场视图，等待参考图缓存完成，再断网刷新：页面应从 Service Worker 与 IndexedDB 重新打开。
11. 断网时在共创/所有者现场视图点击“拍完 +1”并勾选完成：刷新后本地计数仍在；恢复网络后自动同步。
12. 检查浏览器开发者工具 Network：所有请求不包含 DeepSeek Key；二维码内容仅为 `/s/<token>` 完整 URL。
13. 在首页与工作台点击“文字配色”，切换原版荧光、海盐蓝、暮光紫、日落橙、森林绿、玫瑰粉、胶片青；平台主题只切换明暗，不覆盖模块的自选文字配色。
14. 手机端进入工作台后点击“沉浸模式”，确认顶部平台导航与工作栏全部隐藏、内容占满视口；点击“显示导航”可恢复。
