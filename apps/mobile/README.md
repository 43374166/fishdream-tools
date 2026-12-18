# FishDream AI Mobile

鱼梦工具 iOS 客户端，使用 Flutter 3.35.5 / Dart 3.9.2 构建，最低支持 iOS 15.5。

## 已实现功能

- **账号与协议**：用户名/邮箱登录、RSA 登录口令加密、邮箱验证码注册、找回密码、Token 安全持久化与自动续签、协议版本确认、后端配置驱动的 QQ 登录与绑定。
- **用户中心**：头像上传、昵称、性别、生日、签名、邮箱、手机号、修改密码、QQ 绑定/解绑、会员状态与权益对照、退出登录。
- **主题系统**：亮色/暗色/跟随系统、6 套主题色板、3 档圆角、持久化以及页面/弹层/列表过渡动画。
- **故事感拍照策划**：项目列表、自动季节表单、AI/本地模板兜底、角色卡/场景/镜头编辑、剧本/故事板/现场执行、离线缓存与同步、二维码和系统分享。
- **视频策划**：项目列表、生成表单、角色/场景/镜头编辑、可交互机位站位图、运镜/台词/表情/动作、现场拍摄计数、离线同步与分享。
- **MD 转图**：Markdown 编辑/分屏/实时预览、11 套主题、纹理与画布参数、自动分页与分割线拆分、图片素材库、AI 辅助、多张高清 PNG 导出、保存相册和系统分享。
- **本地小工具**：二维码生成、日期提醒与倒计时、密码强度检测与随机生成、AES/Base64/URL/哈希、JWT 解析与 HS 验签、全屏大屏文字；全部本地运行，不包含抠图工具。
- **保留能力**：合同审计、审计历史、OCR、Web 登录扫码确认。

## 目录结构

```text
lib/
  core/           API、会话、用户、协议、主题、通用动效与组件
  features/
    auth/         登录、注册、找回密码、QQ 授权
    profile/      个人中心、会员权益、主题设置
    plan/         故事感拍照策划与离线同步
    video/        视频策划、站位图与现场执行
    markdown/     MD 转图、图片素材库与高清导出
    home/         首页与 5 栏主导航
```

## 运行与测试

默认 API 地址为 `https://tools.fishdream.xyz:10443/prod-api`。本地调试时覆盖：

```powershell
flutter pub get
flutter run --dart-define=API_BASE_URL=http://127.0.0.1:8899/v1
```

Windows 主机可使用 `10.0.2.2` 访问 Android 模拟器宿主，但本轮只重点维护 iOS：

```powershell
flutter analyze
flutter test
```

## iOS 构建

`.github/workflows/ios.yml` 在推送到 `main`（`apps/mobile/**` 有变更）或手动触发时，使用 macOS 15 Runner 构建无签名 iOS 包并上传 Artifact：

- Artifact 名称：`fishdream-ios-unsigned-ipa`
- 包内文件：`FishDream-unsigned.ipa`
- 默认 API：仓库 Variable `MOBILE_API_BASE_URL`，未配置时使用
  `https://tools.fishdream.xyz:10443/prod-api`

签名 IPA / TestFlight 需要在 GitHub Secrets 中另行配置 Apple 证书与描述文件。AppID、AppKey、Apple 密钥和第三方 Secret 均不写入客户端代码或仓库。
