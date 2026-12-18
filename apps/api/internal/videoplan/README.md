# 视频策划模块（video_plan）

该模块独立集成在现有工具站中，不修改故事感拍照策划的数据与页面。

## 入口

- 登录后工作台：`/video-plan`
- 只读/共创分享：`/vs/:token`
- 所有者接口：`/v1/api/video-plan/**`
- 公开分享接口：`/v1/api/video-share/**`

## 核心能力

- AI 两阶段生成：故事骨架 → 视频镜头拆解
- 输入：视频主题、视频类型、时长、画幅、人数、场景、服装、道具、情绪、风格、台词风格
- 每个镜头结构化输出：
  - 景别、机位角度、运镜、焦段、镜头时长、计划条数
  - 真实机位描述与 0–100 俯视坐标系（摄影机位置、朝向、FOV 视野锥）
  - 出镜角色与逐角色站位（X/Y、面向、移动/走位）
  - 角色动作、主要表情、表情与眼神提示
  - 多角色台词（所属角色、台词、情绪、表演提示）
  - 声音、光线、构图与调度备注
- 三种视图：
  1. 视频剧本：角色、场景、镜头、机位、台词、表情动作清单
  2. 机位占位：俯视机位图、FOV 视野锥、角色站位、面向与走位
  3. 现场执行：一屏一镜、拍完 +1、勾选完成、查看机位、高对比浅色
- 项目设定、角色、场景、镜头均可完整编辑；共创模式同样支持
- 二维码只读/共创分享、token 哈希存储、有效期与乐观锁冲突合并
- IndexedDB 本地缓存与待同步队列；Service Worker 覆盖 `/video-plan`、`/vs/*`
- 提供“文字配色”选择器，并支持隐藏平台/模块导航的手机端沉浸模式

## 代码位置

后端：

- `model.go`：数据库表、ProjectDoc、角色/场景/镜头/站位/台词 DTO
- `prompt.go`：两阶段 JSON 系统提示词
- `template.go`：无 AI 或 AI 校验失败时的本地模板
- `schema.go`：枚举、坐标、站位、台词绑定、完整编辑三方合并
- `service.go`：AI 调用、重试、模板降级、会员额度
- `persistence.go`：项目 CRUD、分享、权限与过期校验
- `handler.go` / `routes.go`：HTTP 接口
- `video_plan_test.go`：schema、合并、分享单测

前端：

- `apps/web/src/pages/VideoPlan/index.tsx`：生成首页与项目列表
- `VideoPlanWorkspace.tsx`：自动保存、离线队列、冲突处理、沉浸模式
- `views/VideoScriptView.tsx`：视频剧本视图
- `views/BlockingView.tsx`：机位与站位图
- `views/VideoFieldView.tsx`：现场执行
- `components/BlockingDiagram.tsx`：俯视机位图 SVG
- `components/VideoShotEditorModal.tsx`：机位/站位/台词/表情/动作完整编辑器
- `components/VideoProjectSettingsModal.tsx` / `VideoRoleEditorModal.tsx` / `VideoSceneEditorModal.tsx`
- `components/VideoShareDialog.tsx`：二维码分享
- `schema.ts` / `template.ts` / `api.ts` / `offlineStore.ts`

数据库：

- `apps/api/sql/video_plan.sql`
- `video_plan_projects`
- `video_plan_generations`

## 验收步骤

1. 进入“视频策划”，填写主题、类型、画幅、时长、人数、场景、服装、道具、风格和台词风格。
2. 点击“生成视频策划”，检查角色、场景、镜头数量、总时长及每个镜头的俯视机位图。
3. 编辑项目标题/风格、角色、场景；打开镜头编辑，修改机位 X/Y、朝向、站位、移动、动作、表情、台词、声音与运镜。
4. 切换“机位占位”，检查摄影机视野锥、角色站位和朝向与编辑值一致。
5. 切换“现场执行”，点击“拍完一条 +1”、勾选完成、查看机位、切换高对比浅色。
6. 生成二维码，分别打开 `/vs/:readToken` 和 `/vs/:collabToken`。
7. 只读端无任何编辑入口，共创端可修改并刷新后保留。
8. 打开一次分享页后断网刷新，确认 Service Worker 与 IndexedDB 能恢复现场执行页面。
9. 手机端点击“沉浸模式”，确认平台顶部导航、侧栏、页脚和模块工作栏均隐藏，内容全屏；点击“显示导航”恢复。
