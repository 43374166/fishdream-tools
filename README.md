# 鱼梦工具

项目已经收敛为三部分：

- `apps/web`：合同管理与审计用户端，端口 `8888`
- `apps/admin`：直接使用原 `md2card` 完整源码构建的管理后台，端口 `8890`
- `apps/api`：Gin + GORM API，端口 `8899`
- `apps/mobile`：Flutter 移动端

用户端首页 `/contracts` 是合同管理工作台，支持手写合同、AI 结构化起草、
合同状态与版本管理、搜索，以及 Word、PDF、TXT、Markdown 和图片转可编辑合同；
正文可以导出为 Word 或 PDF。原文件会保留在文件库中，合同数据按用户隔离。

合同审计路由为 `/contract-review`，图片、扫描 PDF、DOCX、TXT、Markdown 都可以
直接作为合同审计文件上传；图片和扫描件中的文字由浏览器在本地提取，不再作为
独立 OCR 产品出现。

PPT制作路由为 `/ppt-generator`，支持直接输入主题、粘贴正文，或上传 PDF、
Word、Markdown、TXT、图片作为资料来源。AI 会生成封面、目录、章节页、内容页、
卡片/数据/时间线页、金句页、结束页及演讲备注；页面可逐页预览、编辑、排序和
新增，最终导出为保留原生文本与形状、可在 PowerPoint / WPS 中继续编辑的 PPTX。

思维导图路由为 `/mind-map`，支持多张导图、快速模板、双向/向右布局、节点拖拽调整
层级、备注与链接、搜索、撤销重做、画布平移缩放、本地自动保存，以及 JSON、
Markdown 和 PNG 导出。工作台采用全画布胶囊节点、分支色系、悬浮工具栏、右侧
属性面板、缩放浮层和小地图布局，并完整跟随平台亮色/暗色主题切换。

Markdown 转图片路由为 `/markdown-image`，支持实时预览、8 套主题、画布宽度、
留白、圆角、背景纹理和页脚设置，并可导出 PNG、JPG、SVG 或直接复制图片。
页面内置 AI 辅助，可生成知识卡片、智能润色、扩写、精简和结构化整理。

Markdown 转文档路由为 `/markdown-document`，支持 A4、A3、Letter 纸张、四套
文档主题、页边距、字号、行距、页眉与页码设置，可导出可编辑 Word、自动分页
PDF，并支持浏览器打印。页面同样内置 AI 辅助，可生成正式文档或对现有内容进行
润色、扩写、精简和结构化整理。

## 公众号 AI 排版

路由为 `/wechat-article`，入口在侧边栏「公众号 AI 排版」。用户输入主题和可选大纲
后，由 AI 返回结构化 `ArticleDoc`（只含 JSON 块，不返回 HTML/CSS），前端再使用
主题模板渲染、Juice 内联样式、DOMPurify 清洗，并只把正文复制到剪贴板，标题由用户
单独复制后手动粘贴到微信公众号后台。页面采用三栏工作台：左侧为 AI 辅助与主题模板，
中间为文章和素材编辑，右侧为更大的手机正文预览；复制按钮统一放在页头。本版本不
调用公众号草稿箱或发布接口。

### 功能范围

- AI 生成：支持主题、可选大纲和 4 种语气；已有内容时可「重新生成」（二次确认后
  覆盖正文）或「追加内容」；相同用户、参数与主题的结果复用 `reuse_cache`，不重复
  调用 AI。未配置 AI 服务时返回本地结构化示例并明确提示，配置后自动切回 AI。
- 内容编辑：中间区域直接使用所见即所得富文本编辑器。AI 生成的结构化内容会转换为
  富文本并写入编辑器，用户可以直接输入并设置标题、正文、引用、加粗、斜体、下划线、
  删除线、文字颜色、文字背景色、字体、字号、左/中/右/两端对齐、列表、超链接、
  行内代码、代码块、表格、分割线和图片。工具栏主要使用图标按钮，字体与字号使用
  带图标的紧凑选择器；超链接与表格通过弹窗设置，表格支持 Tab 切换单元格并在末格
  自动新增一行。粘贴外部内容时会自动转为纯文本，避免带入外链样式。
- 模板主题：内置 13 套完整文章排版主题——`minimal` 清爽极简、`editorial` 杂志编辑、
  `warm` 暖纸生活、`ocean` 海盐蓝调、`forest` 森系自然、`ink` 水墨书卷、
  `sunset` 日落橘光、`rose` 樱花粉雾、`latte` 咖啡拿铁、`midnight` 深色夜读、
  `gold` 黑金高定、`cyber` 科技霓虹、`newspaper` 复古报纸。每套主题分别设计标题
  装饰、小标题、引用、列表、分割线、图片边框/阴影、强调文字与字体层级。预览阶段
  使用 class CSS，点击复制时才生成临时全内联 HTML。
- 素材库：编辑区下方不再常驻素材列表。点击富文本工具栏的「插入图片」时才弹出素材
  选择弹窗，可在弹窗内上传新图片、选择已有素材、填写图片说明和对齐方式后插入当前
  光标位置。图片先经浏览器压缩，再上传到后端统一代理的微信 `media/uploadimg`
  接口；素材元数据按用户隔离保存在 `wechat_article_assets` 表。
- 复制正文：只复制正文内容，不包含文章标题，也不要求必须先填写标题才能复制；支持
  `ClipboardItem` 同时写入 `text/html` 和 `text/plain`；失败时降级为
  `document.execCommand('copy')`，再失败则弹出可全选的手动复制区。
- 草稿与生成记录：标题、富文本正文、主题、文章主题、大纲、语气风格会自动保存到
  后端 `wechat_article_drafts` 表；输入停顿约 0.8 秒、输入框失焦或页面隐藏时触发
  保存。刷新、重新打开页面或清除浏览器本地草稿编号后，会优先恢复上次草稿。
  标题栏显示「待自动保存 / 正在保存 / 已保存 / 保存失败」状态；「草稿与记录」弹窗可
  查看多份草稿、新建空白草稿、打开或删除历史草稿。每次 AI 生成成功（含示例与缓存
  复用）都会写入 `wechat_article_generations` 表，可在「生成记录」中再次载入为新草稿
  或追加到当前草稿。草稿图片通过 `data-asset-id` 关联素材表，恢复时重新绑定素材地址。

### 后端接口

后端接口挂在已认证的 `/v1` 路由组下；前端请求仍写文档约定的 `/api/...`，由现有
网关/代理自动映射到 `/v1/api/...`：

| 方法 | 路径（前端写法） | 完整后端路径 | 作用 |
|---|---|---|---|
| `POST` | `/api/ai/generate` | `/v1/api/ai/generate` | AI 生成结构化文章块 |
| `POST` | `/api/assets/upload` | `/v1/api/assets/upload` | 后端代理微信素材上传或 mock 上传 |
| `GET` | `/api/assets` | `/v1/api/assets` | 当前用户素材列表 |
| `POST` | `/api/html/sanitize` | `/v1/api/html/sanitize` | 复制前服务端二次 HTML 清洗与图片校验 |
| `GET` | `/api/drafts` | `/v1/api/drafts` | 当前用户草稿列表（摘要） |
| `POST` | `/api/drafts` | `/v1/api/drafts` | 新建并保存草稿 |
| `GET` | `/api/drafts/:draftId` | `/v1/api/drafts/:draftId` | 获取草稿完整内容 |
| `PUT` | `/api/drafts/:draftId` | `/v1/api/drafts/:draftId` | 自动更新草稿 |
| `DELETE` | `/api/drafts/:draftId` | `/v1/api/drafts/:draftId` | 删除草稿 |
| `GET` | `/api/generations` | `/v1/api/generations` | 当前用户 AI 生成记录列表 |
| `GET` | `/api/generations/:generationId` | `/v1/api/generations/:generationId` | 获取生成记录的结构化正文 |
| `DELETE` | `/api/generations/:generationId` | `/v1/api/generations/:generationId` | 删除生成记录 |

`POST /api/assets/upload` 使用 multipart 图片字段 `file`（同时兼容 `media`）。限制：
仅允许真实内容嗅探为 JPEG/PNG 的图片、最大 8MB、最长边 12000px、像素数不超过
4000 万；文件名会去掉路径、控制字符并限制长度。前端会优先保留 ≤950KB 的
JPG/PNG，大图自动压缩为 JPEG 后再上传。

### 微信素材与 mock 模式

- 仅读取后端环境变量 `WECHAT_MP_APP_ID`、`WECHAT_MP_APP_SECRET` 作为公众号素材
  接口凭据；它们必须来自公众号（服务号/订阅号），不能复用小程序登录用的
  `WX_APP_ID`、`WX_APP_SECRET`。AppID/AppSecret 只在服务端使用，前端代码和接口
  响应都不会返回密钥。
- 配置凭据后，后端使用 `/cgi-bin/token` 获取并缓存 `access_token`，再代理
  `/cgi-bin/media/uploadimg`。微信返回的图片地址会校验域名并统一规范为
  `https://mmbiz.qpic.cn/...`；无效 token 会清缓存并重试一次。
- 未配置凭据时进入 mock 模式，返回 `https://mmbiz.qpic.cn/mock/<assetId>/640`
  占位地址与 `status: "mock"`。预览区只保留一条必要的「当前为模拟上传，粘贴到
  公众号前需手动替换图片」提醒，复制前还会再次确认。
- 真实上传依赖公众号素材接口权限；公众号后台仍需用户手动粘贴，MVP 不包含草稿箱、
  发布或群发 API。

### 复制与安全清洗流程

1. 只将正文通过主题模板渲染为 `<section>` 结构的 HTML 字符串（不含标题，文本全部转义）。
2. 使用 `juice.inlineContent` 临时内联当前主题 CSS。
3. 使用 DOMPurify 白名单清洗：保留 `section/h1-h4/p/blockquote/ul/ol/li/strong/em/u/s/
   code/pre/a/br/span/img/table/thead/tbody/tfoot/tr/th/td` 及对应安全属性；移除
   `script/style/link/iframe`、`id`、`class`、事件属性、外链 CSS 等。
4. 自定义 CSS 白名单移除 `position`、`url()`、`expression()`、`javascript:`、
   `display:grid` 等不兼容或危险样式，同时保留文字颜色、背景色、字体、字号、对齐、
   下划线/删除线、表格边框与代码块等安全内联样式。
5. 校验每个 `<img src>` 必须为 `https://mmbiz.qpic.cn/...`；外部图床和 `data:` 图片
   会被阻止。
6. 超链接仅允许 `http/https/mailto/tel`；外链会统一补全 `target="_blank"` 与
   `rel="noopener noreferrer"`，`javascript:`、`data:` 等危险协议会被移除。
7. 调用后端 `POST /api/html/sanitize` 做服务端二次清洗、富文本样式白名单和图片域名复核。
8. 写入剪贴板，成功后短暂提示「正文已复制，直接去公众号粘贴即可」。

### 验收步骤

1. 打开 `/wechat-article`，输入主题和可选大纲，点击「AI 生成文章」。
2. 在中间富文本编辑器中试用加粗、斜体、下划线、删除线、文字颜色、背景色、字体、
   字号、对齐、超链接、表格、行内代码和代码块，确认编辑器与手机预览实时同步；
   在表格中按 Tab 确认可切换单元格并在末格自动新增一行。
3. 切换多套主题确认标题、引用、列表、表格、代码块和图片样式同步变化。
4. 点击工具栏「插入图片」，在弹窗中上传图片，确认返回「已上传」或「模拟」，mock
   模式出现明确警告。
5. 选择素材、填写图片说明和对齐方式后点击「插入到正文」，确认图片出现在当前光标
   位置且预览同步更新。
6. 点击「复制到公众号」，检查复制后的 HTML 不含 `<style>`/`<script>`/`id`/
   `position`，颜色、字体、字号、对齐、表格、代码、链接和图片样式均已内联，
   所有 `<img src>` 都是 `mmbiz.qpic.cn`；确认复制内容不包含文章标题，纯文本也不含标题。
7. 在公众号后台正文区手动粘贴，检查段落、引用、列表、表格、代码、链接、
   图片圆角和间距。公众号对正文外链可点击权限受账号类型与后台规则限制，但链接文字
   与样式会保留。
8. 禁止剪贴板权限或模拟失败，确认出现手动复制弹窗且可以全选复制。
9. 输入标题、主题和正文，等待状态显示「已保存」后刷新页面，确认标题、正文、主题、
   大纲、语气和选中模板全部恢复；打开「草稿与记录」确认可新建、打开和删除草稿。
10. 完成一次 AI 生成后打开「草稿与记录 → 生成记录」，确认记录出现，并可载入为
    新草稿或追加到当前草稿；刷新后生成草稿仍可恢复。

浏览器剪贴板写入要求安全上下文（HTTPS 或 localhost）；不可用时自动进入降级流程。

## 抠人九宫格

路由为 `/gadgets/cutout-grid`，入口在「小工具 → 抠人九宫格」。用户可以上传照片，
在浏览器本地抠出人物透明图层，直接保存透明人物 PNG，或将人物拖拽、缩放到 3×3
九宫格中的任意位置，按行优先导出单张完整图或 9 张独立 PNG。

### 架构边界

- 原图解码、人物抠图、九宫格裁切、拖拽、缩放和 PNG 合成都只在浏览器本地完成。
- 原图、透明人物图层、预览帧和合成结果不会出现在任何后端请求中。
- 后端 `apps/api/internal/gadgetexport` 只负责登录态与会员校验、导出授权、
  配额扣减、水印/分辨率/ZIP 配置下发以及导出日志。
- 单张模式调用一次 `composeRegion(ctx, 0, 0, W, H)`；九张模式按 3×3 区域
  调用 9 次 `composeRegion(ctx, sx, sy, sw, sh)`。预览、单张导出和九张裁切
  共用这一个合成入口，页面没有为九张模式另写裁切逻辑。
- 九宫格边界按 `gridW = Math.floor(width / 3)`、`gridH = Math.floor(height / 3)`
  计算，余数归入最后一列/最后一行；九张输出边界在整图输出坐标中统一取整，
  因此 9 张拼合后的总尺寸与单张完整图一致。
- 抠图完成后可直接点击「保存透明 PNG」。会员/管理员按原图宽高直接无损编码 RGBA
  透明人物图层，不二次缩放、不叠加水印；免费用户仍按后端下发的分辨率上限与水印策略
  输出。该保存操作同样走授权、确认和配额流程，`mode` 为 `cutout`。

### 抠图依赖与资源

- 前端使用 `@imgly/background-removal@1.7.0`，模型固定为 `isnet_fp16`，
  输出 `image/png`，推理运行在页面自己的 Web Worker 中：支持 WebGPU 时优先使用
  GPU 加速，浏览器不支持 WebGPU 或 GPU 推理异常时自动回退到 CPU/WASM。
- 需要 `onnxruntime-web@1.21.0`；九宫格 ZIP 使用 `fflate` 在本地打包。
- 默认模型/WASM 来源为
  `https://staticimgly.com/@imgly/background-removal-data/1.7.0/dist/`。
  该地址只提供公开模型与 WASM 推理资源，不会接收用户照片；首次抠图会下载并缓存，
  后续可复用浏览器缓存。
- 如需自建静态资源，可把同版本 `package/dist` 内容放到自己的静态目录，并设置
  `VITE_IMGLY_PUBLIC_PATH=/你的资源目录/`。
- 本功能没有接入其他未声明的第三方云服务。

### 导出授权接口契约

接口挂在已认证的 `/v1` 路由下，前端不手写 `/v1`：

| 方法 | 路径 | 作用 |
|---|---|---|
| `GET` | `/me` | 返回会员状态、今日配额与当前导出策略 |
| `POST` | `/export/authorize` | 校验会员与配额，签发短期授权 token 和导出配置 |
| `POST` | `/export/confirm` | 校验 token、扣减配额并记录导出日志 |

授权请求只允许导出元数据，不包含图片数据；`mode` 支持 `single`、`nine`、`cutout`：

```json
{
  "mode": "single",
  "targetWidth": 3000,
  "targetHeight": 4000,
  "gridCount": 9,
  "wantOriginalQuality": false
}
```

成功授权响应：

```json
{
  "allowed": true,
  "token": "短期签名授权token",
  "expiresAt": 1730000000,
  "maxLongEdge": 1440,
  "watermark": {
    "enabled": true,
    "text": "鱼梦工具 · 免费版",
    "opacity": 0.35
  },
  "allowZip": false,
  "quotaRemaining": 5
}
```

默认策略由后端决定，前端不会因为本地状态自行放宽：

| 策略 | 免费用户 | 会员用户 |
|---|---|---|
| 每日导出次数 | 5 次 | 100 次 |
| 最大长边 | 1440px | 不限制，按原图最高画质 |
| 水印 | 启用（每张导出图右下角） | 禁用 |
| 九宫格 ZIP | 禁止，仅逐张下载 | 允许 |
| 申请原图画质 | 拒绝并返回升级引导 | 允许 |

导出流程固定为：授权 → 本地生成 PNG（`cutout` 直接编码透明人物图层）→ 全部成功后
再调用 `confirm` → 扣减配额 → 下载。授权失败、合成失败或确认失败都不会触发下载；
`confirm` 失败不会扣配额。
授权 token 使用 HMAC-SHA256 签名，绑定用户、模式、目标宽高、宫格数和画质选项，
有效期 3 分钟且只能确认一次。相关数据表为 `gadget_export_authorizations`、
`gadget_export_daily_usage` 和 `gadget_export_logs`，不保存图片字节。

### 一致性与安全说明

一致性验证步骤：

1. 上传照片并等待人物透明图层完成，点击「保存透明 PNG」，确认下载文件为原图宽高、
   8-bit RGBA、带透明背景的无损 PNG，并确认配额已扣减。
2. 将人物拖到跨越格线的位置，以会员/无水印配置导出一次「单张完整图」。
3. 切换为「九张独立图」直接导出，不调整人物位置。
4. 将 9 张 PNG 按 `01`–`09` 行优先拼合，对比单张图的分辨率与跨格人物位置。

免费策略要求“每张导出图右下角都有水印”，因此免费九张图拼合后会在每格右下角都
看到水印，而单张图只在整图右下角显示水印；这是授权配置的预期差异。底层画面合成
仍由同一个 `composeRegion` 完成。拖拽位置会对齐到原图像素网格；在会员无水印、
人物保持 100% 缩放的实测场景中，九张拼合与单张图逐像素一致（差异像素数为 0）。
缩放人物后几何位置与裁切边界仍保持一致，格线接缝处可能出现不超过 2 个色阶的
抗锯齿差异。

**纯前端导出无法绝对防止绕过会员限制。** 当前实现通过“每次导出必须后端授权 +
短期签名 token + 一次性 confirm + 配额账本”提高绕过门槛，但拥有浏览器完全控制权的
用户仍可能修改本地前端代码或伪造本地下载。如果后续需要强防绕过，必须由后端参与
最终产物控制，例如服务端加水印、服务端合成，或返回带签名/受控下载链接的最终文件。

服务端会按“用户 + 合同完整内容 SHA-256”缓存成功的审计结果。同一用户再次提交
相同合同时直接返回最近一次结果，不再调用 DeepSeek，也不会新增重复审计记录。

AI 配置不在用户端。管理员通过基于原 `md2card` 的 `apps/admin` 登录后维护
DeepSeek API Key、Base URL、模型、超时、最大输入长度和合同审计提示词。
原项目目录 `D:\FishDreams\md2card` 不会被修改。

管理后台的「会员管理」支持给用户开通限期或永久会员，并可配置：

- 免费用户每月合同审计次数（默认 3 次）
- 会员每月合同审计次数（默认 50 次）
- 免费用户审计记录保留天数（默认最近 7 天）
- 图片 / 扫描件合同审计是否需要会员
- 完整报告是否需要会员

会员限制同时在服务端执行，无法通过修改前端页面绕过。

## 本地启动

```powershell
# 合同审计用户端
npm --prefix apps/web run dev

# 独立管理后台
npm --prefix apps/admin run dev

# API
go -C apps/api run ./cmd/server
```

本地地址：

- 用户端：http://127.0.0.1:8888/
- 管理后台：http://127.0.0.1:8890/
- API 健康检查：http://127.0.0.1:8899/healthz
- 线上合同工具站：https://tools.fishdream.xyz:10443/

`tools.fishdream.xyz:10443` 使用 [`apps/web/nginx-tools.conf`](apps/web/nginx-tools.conf)
作为独立 Nginx 配置，前端静态文件部署到 `/opt/fishdream/tools/current`，
`/prod-api/**` 反代到服务器本机的 `127.0.0.1:8899`。

## 配置

DeepSeek 初始配置可以通过 API 环境变量提供：

```dotenv
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
```

之后在独立管理后台保存的配置优先，API Key 使用 AES-256-GCM 加密存储。
管理接口仅允许超级管理员访问，用户端永远不会收到 API Key。

华为 OBS 负责保存合同原件和扫描图片：

```dotenv
OBS_ACCESS_KEY_ID=
OBS_SECRET_KEY=
OBS_BUCKET_NAME=
OBS_BUCKET_URL=
OBS_ENDPOINT=
```

## 验证

```powershell
npm --prefix apps/web run typecheck
npm --prefix apps/web run build
npm --prefix apps/admin run typecheck
npm --prefix apps/admin run build
go -C apps/api test ./...
```
