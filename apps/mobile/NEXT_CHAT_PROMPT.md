# 下一对话提示（Flutter iOS 开发）

你是一名资深 Flutter / iOS 全栈工程师。请继续开发 `fishdream-tools` 仓库中的移动端应用，不要重写整个项目，先阅读现有代码、接口和数据结构，再在现有 Flutter 工程上增量实现。

## 本轮范围

- 只重点开发 iOS，Android 暂时不要投入时间，也不要为了 Android 做额外兼容改造。
- 保持现有 Web、后台管理、Go API 的行为不被破坏。
- 所有密钥、数据库密码、第三方 AppSecret 都不要写进代码或提交到 Git；通过 `--dart-define`、项目配置或后端接口获取。
- 不引入不必要的重型依赖，优先复用 `apps/mobile` 已安装的 Provider、Dio、flutter_secure_storage、image_picker、file_picker、flutter_markdown 等能力。

## 仓库与技术栈

- 仓库：`https://github.com/43374166/fishdream-tools.git`，主分支 `main`。
- `apps/mobile`：Flutter 移动端，当前使用 Flutter `3.35.5`、Dart SDK `^3.9.2`，iOS 最低版本 `15.5`。
- `apps/api`：Go + Gin + GORM + MySQL 后端，接口统一前缀为 `/v1`。
- `apps/web`：React + Vite 用户端，是移动端功能对齐的主要参考实现。
- `apps/admin`：React + Vite 管理后台。
- 线上用户端入口：`https://tools.fishdream.xyz:10443/`，Nginx 会把 `/prod-api/**` 重写到后端 `/v1/**`。
- 手机端请求 `https://tools.fishdream.xyz:10443/prod-api` 即可访问后端；本地调试通过 `--dart-define=API_BASE_URL=...` 覆盖。
- 已添加 `.github/workflows/ios.yml`：推送到 `main` 或手动触发后，用 macOS Runner 构建无签名 iOS IPA，并上传 Artifact `fishdream-ios-unsigned-ipa`。如果后续提供 Apple 证书和描述文件 Secret，再扩展为签名 IPA / TestFlight；不要把 Apple 私钥直接写进仓库。

## 当前移动端已有基础

现有 `apps/mobile` 是早期版本，已有：

- 用户名/邮箱登录、RSA 登录口令传输、Access/Refresh Token 保存与自动续签；
- 注册、邮箱验证码、找回密码的基础表单；
- 亮色/暗色主题切换与持久化；
- 合同文件上传、AI 合同审计、OCR、历史记录等旧页面骨架；
- 当前底部导航仍是「合同审计 / 审计记录」，界面和功能都还比较初级。

请先用工具阅读 `apps/mobile/lib`、`apps/mobile/pubspec.yaml`、`apps/mobile/ios`，再对照 Web 端与 Go 后端，不要假设页面已经完成。

## 本轮开发优先级（严格按顺序推进）

### 1. 登录与注册（最高优先级）

对齐 Web 端登录注册体验：

- 登录：用户名/邮箱 + 密码，Loading、错误提示、密码显示切换、自动登录/续签；
- 注册：用户名、邮箱、邮箱验证码、密码、确认密码；发送验证码倒计时与频控提示；
- 注册前必须勾选用户协议和隐私政策，未勾选禁止注册；
- 找回/重置密码流程；
- 接入 QQ 登录能力：保留「QQ 登录 / QQ 扫码授权」入口，配置全部来自后端接口，不在 App 写死 AppID/AppKey；移动端可优先做 Web OAuth 跳转或在 App 内打开授权页，后续再增强 QQ App SDK；
- 账号异常、禁用、网络错误、Token 失效要有清晰中文提示；
- 登录/注册界面按 iOS 移动端设计，不要照抄 Web 桌面布局。

### 2. 个人信息与用户中心

- 个人资料：头像上传/更换、昵称、性别、生日、个性签名、邮箱、手机号；
- 修改密码；
- QQ 绑定状态、绑定与解绑入口；
- 会员状态、到期时间、权益说明与免费/会员额度展示；
- 退出登录、注销/删除账号或跳转对应页面（按后端已有能力实现）；
- 所有资料修改后及时刷新 Provider 状态并同步后端。

### 3. 用户协议、隐私政策与主题

- 完整接入《用户协议》《隐私政策》《会员权益说明》等页面，内容优先复用 Web 端现有法律文本或通过后端可配置内容提供；
- 首次启动、注册、登录时正确处理协议同意状态；协议版本更新后需要重新确认；
- 主题系统：亮色 / 暗色 / 跟随系统、主题色或调色板、圆角与可读性设置，状态持久化；
- 确保所有新页面都支持亮/暗主题，不使用写死的浅色背景导致文字看不清。

### 4. 故事感拍照策划（核心功能）

对齐 Web 端 `apps/web/src/pages/PhotoPlan` 与后端 `/v1/api/plan/**`：

- 项目列表、创建、打开、编辑、删除、自动保存/同步、分享链接；
- 生成表单至少包含：主题、人数、季节（按当前日期自动计算，不要求用户选择）、天气、时间段、角色姓名与性别、场景偏好、情绪、风格、服装、道具、动作偏好、拍摄角度偏好；
- 生成后支持角色卡、场景、镜头清单完整编辑（角色姓名/性别/身份/服装/道具等，场景时间/天气/光线/节拍，镜头动作/景别/角度/焦段/张数）；
- 至少实现剧本视图与现场执行视图，故事板/机位图按移动端体验逐步补齐；
- 复刻 Web 端已有能力：季节自动计算、天气/时间段、角色性别、动作与角度偏好、AI 二次生成、二维码分享、离线缓存/重试。

### 5. 视频策划（核心功能）

对齐 Web 端 `apps/web/src/pages/VideoPlan` 与后端 `/v1/api/video-plan/**`：

- 项目列表、创建、打开、编辑、删除、保存同步、分享；
- 生成表单至少包含：主题、视频类型、时长、画幅、人数、季节（自动）、天气、时间段、角色姓名与性别、场景、情绪、风格、服装、道具、台词风格；
- 项目内可编辑角色、场景、镜头；
- 镜头信息完整展示：机位、站位、景别、角度、运镜、焦段、动作、表情、台词、声音、光线、备注、拍摄条数计数；
- 至少实现视频剧本视图、机位占位/Blocking 视图、现场执行视图；移动端可用卡片、抽屉、底部弹层替代 Web 桌面三栏布局；
- 复用现有分享与协作接口，并注意移动端刷新与冲突处理。

### 6. MD 转图

对齐 Web 端 `apps/web/src/pages/MarkdownImage`，服务端接口参考 `/v1/api/image-library/**`：

- Markdown 编辑与实时预览，支持主题、配色、字体、间距和手机端沉浸预览；
- 支持导入/粘贴文本与图片，接入用户图片素材库（上传、选择、复用、删除）；
- 支持自动拆分为多张长图/卡片，也支持用户用分割线手动拆分；
- 高分辨率导出（尽可能保持放大清晰），支持保存到系统相册、系统分享和复制图片；
- 注意 iOS 相册权限说明、导出内存占用与大图性能。

## 接口与开发原则

- 先读后端路由与 DTO，不要猜字段：
  - 登录/注册/验证码/QQ：`apps/api/internal/auth`
  - 个人资料与头像：`apps/api/internal/user`
  - 会员权益：`apps/api/internal/membership`
  - 拍照策划：`apps/api/internal/plan`
  - 视频策划：`apps/api/internal/videoplan`
  - 图片素材库与 MD 转图：`apps/api/internal/imagelibrary`、`apps/api/internal/markdownai`
- 所有需要登录的接口携带与现有 `ApiClient` 一致的授权头；Token 过期自动刷新；
- 页面状态使用 Provider/ChangeNotifier 或现有架构一致的方式管理，不要新增互相冲突的状态体系；
- 把网络错误、空数据、加载状态、离线状态都做明确反馈；
- 新代码必须通过 `flutter analyze`，关键流程补单元测试/Widget 测试；
- 修改代码后提交到 `main`，GitHub Actions 会自动触发 iOS 构建；也可以使用 `workflow_dispatch` 手动触发。构建产物是 `FishDream-unsigned.ipa`，签名/TestFlight 需要另行配置 Apple 证书 Secret。

## 建议的第一步

先阅读仓库结构、`apps/mobile` 当前代码、Web 端参考页面和后端 DTO，列出差异清单与实施计划；然后从「登录/注册 + 协议勾选 + 会话持久化」开始实现，完成后跑 `flutter analyze` 和测试，再继续个人中心与主题。每完成一个优先级功能就提交一次 Git，方便 GitHub Actions 持续验证 iOS 构建。
