# 动静分离部署与运维手册

> 目标：在 **1Mbps（≈128KB/s）** 的服务器上实现首页极速加载。
> 核心思路一句话：**让服务器只负责吐一个几 KB 的 `index.html`，其余全部走 CDN。**

---

## 一、架构总览

```
                          ┌──────────────────────────────────────┐
   ① index.html (5KB)     │  华为云服务器  1Mbps                  │
   ◄──────────────────────│  Nginx  /usr/share/nginx/html         │
                          │    └── try_files → SPA 兜底            │
   ④ /prod-api/**         │    └── /v1/** → Go :8899 (+proxy_cache)│
   ◄──────────────────────│                                       │
                          └──────────────────────────────────────┘
                          ┌──────────────────────────────────────┐
   ② entry.js + vendor   │  华为云 OBS 桶 fishdream                 │
   ③ 懒加载 chunk (按需)  │    └── md2card/  ← 前端产物            │
   ◄──────────────────────│         └── CDN 加速域名（回源 OBS）    │
                          └──────────────────────────────────────┘
```

### 为什么这样能解决 1M 带宽瓶颈

| 措施 | 效果 |
|---|---|
| `base` 指向 CDN 绝对地址 | 服务器出口流量从「十几 MB」降到「5KB」 |
| 路由懒加载 + 不预载 | 首屏只下载 entry/vendor，其余 40+ 页面用到才下 |
| `contenthash` 文件名 | 老用户二次访问几乎 0 字节（强缓存） |
| index.html 内联骨骼屏 CSS | HTML 一到就出画面，不等 JS |
| CDN 承担全部静态流量 | 1Mbps 只影响首屏那 5KB，后续下载走 CDN 带宽 |

---

## 二、本次改动清单

### 构建 / 打包

| 文件 | 改动 |
|---|---|
| `vite.config.ts` | CDN `base`、contenthash、分包策略、gzip/brotli 开关、Rollup 提升修复 |
| `build/plugin-html-cdn.ts` | **新增** 删除 `modulepreload` 与懒加载 chunk 的 render-blocking CSS |
| `build/plugin-monaco-workers.ts` | **新增** 替代 `vite-plugin-monaco-editor`（后者在绝对 URL base 下会崩） |
| `build/plugin-route-chunk-manifest.ts` | **新增** 生成「路由 → chunk CDN 地址」清单，供空闲预取 |
| `build/plugin-deploy-meta.ts` | **新增** 产出 `dist/deploy-meta.json`，让部署脚本读到的配置与产物一致 |
| `index.html` | 移除 Google Fonts / `modulepreload`，内联首屏骨骼屏，`#root:empty` 控制显隐 |
| `tsconfig.json` | 补上 `baseUrl` + `paths`（此前 `@/` 别名 tsc 解析不了，全项目 286 条报错 → 101 条） |

### 代码

| 文件 | 改动 |
|---|---|
| `src/utils/theme.ts` | **修 bug**：删除 `import * as monaco`（首屏依赖链上，会把数 MB 的 Monaco 拖进 entry） |
| `src/utils/index.ts` | **修 bug**：移除 `export * from './monaco-loader'`（barrel 泄漏，同上） |
| `src/Layout/Header/index.tsx` | 改从 `@/utils/theme` 直接引入，绕开 barrel |
| `src/components/LazyLoad/index.tsx` | **新增** 组件级懒加载（idle / visible / interaction 三种策略） |
| `src/pages/Home/index.tsx` | 用 `LazyLoad` 包住 `PerformanceMonitor`，把 ECharts(~1MB) 踢出首页 |
| `src/common/prefetch.ts` | **新增** 空闲预取（Vite 版的 `webpackPrefetch`，且弱网自动关闭） |
| `src/components/Performance/PreloadStrategy.tsx` | 重写：旧实现用完全动态 `import()`，Vite 无法分析，**预加载从未生效** |
| `src/common/deployConfig.ts` | **新增** 部署相关配置的唯一事实来源 |

### 部署 / 运维

| 文件 | 说明 |
|---|---|
| `nginx.conf` | 重写：1M 优化、SPA 兜底、API 反代+缓存、缓存策略、安全 |
| `scripts/deploy.js` | **新增** 一键部署（构建 → OBS sync → 上传 index.html） |
| `build.cmd` | 重写：薄封装 `deploy.js`，不再整包 tar 上传 |
| `DEPLOY.md` | 本文件 |

---

## 三、首次部署：按顺序做这 5 步

### 步骤 1 · 确认 CDN 域名

打开 `src/common/deployConfig.ts`，把 `CDN_BASE` 改成**已绑定该 OBS 桶的 CDN 加速域名**：

```ts
export const CDN_BASE = 'https://cdn.fishdream.xyz/';   // 末尾必须带 /
```

> 当前默认值是 OBS 桶域名直连：
> `https://fishdream.obs.cn-north-4.myhuaweicloud.com/md2card/`
> 能用，但没有 CDN 的缓存/压缩/防盗链能力，**强烈建议绑 CDN**。

在华为云 CDN 控制台：**添加域名 → 源站类型「对象存储」→ 选桶 `fishdream` → 加速范围「境内」**。
绑好后按控制台提示给 `cdn.fishdream.xyz` 加 CNAME 解析。

验证：
```bash
curl -I https://cdn.fishdream.xyz/
```

### 步骤 2 · 安装并配置 obsutil

下载：<https://support.huaweicloud.com/utiltg-obs/obs_11_0003.html>，解压后加入 PATH。

```bash
obsutil config -i=<OBS_ACCESS_KEY_ID> -k=<OBS_SECRET_KEY> -e=obs.cn-north-4.myhuaweicloud.com
```

> AK/SK 就在 `fish-dream-go/.env` 里的 `OBS_ACCESS_KEY_ID` / `OBS_SECRET_KEY`。
> ⚠️ 不要把 AK/SK 写进本仓库任何文件。

验证：
```bash
obsutil ls obs://fishdream/
```

### 步骤 3 · 配置服务器免密登录

`deploy.js` 用 `scp` 上传 index.html，建议配免密：

```bash
ssh-keygen -t ed25519                                  # 本机，已存在则跳过
type %USERPROFILE%\.ssh\id_ed25519.pub | ssh root@1.94.246.32 "cat >> ~/.ssh/authorized_keys"
```

验证：
```bash
ssh -o BatchMode=yes root@1.94.246.32 "echo ok"
```

### 步骤 4 · 更新服务器 Nginx

```bash
# 本机
scp nginx.conf root@1.94.246.32:/usr/local/nginx/conf/nginx.conf

# 服务器上
mkdir -p /usr/local/nginx/cache/proxy      # ← 不建这个目录 nginx 会起不来
mkdir -p /etc/nginx/ssl              # 证书目录（已有则跳过）
nginx -t                                   # 先校验语法
nginx -s reload                            # 再热加载
```

### 步骤 5 · 部署

```bash
build.cmd --check-cdn
```

或直接用 node：

```bash
node scripts/deploy.js --check-cdn
```

脚本会：`yarn build` → `obsutil sync dist/ → obs://fishdream/md2card/` → `scp dist/index.html` 到服务器。

推荐先在 `--dry-run` 下看一眼要执行的命令：

```bash
node scripts/deploy.js --dry-run
```

---

## 四、Task 6 · 安全与防刷（**必做**）

> 静态资源放在 OBS + CDN 上，是**按流量计费**的。防盗链没配好，
> 别人把你的 JS/CSS 地址贴到自己站上，流量全部算你的钱。

### 4.1 桶 ACL：公共读、私有写

OBS 控制台 → 桶 `fishdream` → **权限管理 → 桶 ACL** → 勾选「公共读」，**不要**勾「公共读写」。

命令行方式：
```bash
obsutil chattri obs://fishdream -acl=public-read
```

> 「公共读写」意味着任何人都能往你的桶里写文件（传黄赌毒内容、塞满存储、盗刷流量）。
> 上传动作永远走 `obsutil` + AK/SK 鉴权，不需要公共写权限。

### 4.2 Referer 防盗链（**最关键的一步**）

**OBS 侧：** 控制台 → 桶 → **数据安全 → 防盗链** → 添加规则

| 配置项 | 值 |
|---|---|
| 是否开启 | 开启 |
| 防盗链类型 | 白名单 |
| 域名列表 | `*.fishdream.xyz`<br>`fishdream.xyz`<br>`localhost`<br>`127.0.0.1` |
| 允许空 Referer | ✅ **必须勾选** |
| 命中后返回 | 403 |

> ⚠️ **「允许空 Referer」一定要勾。**
> 用户在地址栏直接输网址、从收藏夹打开、从微信/QQ 内打开时，浏览器**不发 Referer**。
> 不勾这一项，这些用户会全部收到 403，站点看起来就是坏的。

**CDN 侧再配一层（双保险）：** CDN 控制台 → 域名管理 → **访问控制 → Referer 防盗链** → 同样配白名单 + 允许空 Referer。

> 为什么两层都要配：OBS 桶域名是可以被直接访问的（绕过 CDN）。
> 只在 CDN 配防盗链，攻击者直接打 OBS 桶域名就绕过了。

### 4.3 其它必做项

- **用量封顶**：CDN 控制台 → 域名管理 → 用量封顶，设置日流量上限（例如 20GB）。被刷时自动停服，而不是收到天价账单。
- **告警**：CDN + OBS 都配置「流量 / 带宽」告警，阈值取日常峰值的 2~3 倍。
- **访问日志**：开启 CDN 访问日志，异常时可回溯来源 IP / Referer。
- **AK/SK 保护**：
  - 不要把 `fish-dream-go/.env` 提交到 git（确认 `.gitignore` 已包含）。
  - 定期轮换 AK/SK（IAM → 访问密钥）。
  - 更安全：给 `obsutil` 单独建一个**只有该桶写权限**的子账号，不用主账号 AK/SK。
- **HTTPS**：CDN 配置证书，开启 HTTP/2 与 TLS 1.3。
- **服务器侧**：`nginx.conf` 已加 `location ~ /\.(?!well-known) { deny all; }` 与敏感后缀封禁。

### 4.4 验证防盗链生效

```bash
# 带合法 Referer → 应返回 200
curl -I -e "https://fishdream.xyz/" https://cdn.fishdream.xyz/md2card/js/index.js

# 带非法 Referer → 应返回 403
curl -I -e "https://evil.example.com/" https://cdn.fishdream.xyz/md2card/js/index.js

# 空 Referer → 应返回 200（否则用户直接输网址会打不开）
curl -I https://cdn.fishdream.xyz/md2card/js/index.js
```

---

## 五、静态资源缓存策略

| 资源 | 位置 | `Cache-Control` | 谁负责 |
|---|---|---|---|
| `index.html` | 服务器 | `no-cache, no-store, must-revalidate` | `nginx.conf`（已配） |
| `js/` `css/` `img/` `fonts/` `monacoeditorwork/` | OBS/CDN | `public, max-age=31536000, immutable` | `deploy.js` 的 `-meta` 参数（已配） |

**为什么 JS/CSS 可以放心 `immutable`：** 文件名带 contenthash
（`js/index.BL5jsi1S.js`）。内容变则文件名变，同一个 URL 的内容**永不改变**，
所以浏览器可以永久缓存、永不重新验证。这是「二次访问几乎零流量」的关键。

**为什么 index.html 必须 `no-cache`：** 它引用的是带 hash 的新文件名。
如果 index.html 被缓存，用户会拿着旧 html 去请求**已经不存在的**旧 JS → 白屏。

### CDN 缓存规则建议

CDN 控制台 → 域名管理 → 缓存配置：

| 路径 | 缓存时间 |
|---|---|
| `/*.js`、`/*.css`、`/img/*`、`/fonts/*`、`/monacoeditorwork/*` | 365 天 |
| `/index.html`（若存在） | 0 秒（不缓存） |

### 关于压缩（Gzip / Brotli）

**推荐做法：在 CDN 开「智能压缩」**（CDN 控制台 → 域名管理 → 智能压缩 → Gzip + Brotli）。

- 源站（OBS）→ CDN 的流量**不计费**，让 CDN 拉未压缩文件再压缩下发最省事、最不容易出错。
- 需要构建期预压缩时：`set PRE_COMPRESS=1 && yarn build`（产出 `.gz` / `.br`）。
  ⚠️ 用这条路必须保证 OBS 上这些对象带正确的 `Content-Encoding` 元数据，
  否则 CDN 会把 `.gz` 当普通文件下发，浏览器直接报错。

---

## 六、日常发布流程

```bash
build.cmd
```

就这一条。内部依次做：

1. `yarn build` → 产出 `dist/`
2. `obsutil sync dist/ obs://fishdream/md2card/ -exclude=index.html -meta="Cache-Control:public, max-age=31536000, immutable"`
3. `scp dist/index.html root@1.94.246.32:/usr/share/nginx/html/`

### 为什么默认不删 OBS 上的旧文件

`-delete` 只对**同一个版本内**的清理有意义。跨版本删除是危险的：
旧 `index.html` 可能还在用户浏览器或 CDN 缓存里，它引用的是旧 JS 文件名，
删掉那些文件会让这批用户白屏。

确需清理时（例如存储快满了）：

```bash
node scripts/deploy.js --prune --yes
```

脚本会在执行前打印醒目警告。

---

## 七、常见问题

### Q1. 部署后整站白屏，控制台报 CORS 错误 / 资源 404

按顺序查：

1. **CDN 是否返回 CORS 头。** ES module 跨域加载**必须**有
   `Access-Control-Allow-Origin`。缺了会整站白屏，且只报 CORS 错，很难查。
   CDN 控制台 → 域名管理 → HTTP 响应头 → 添加 `Access-Control-Allow-Origin: *`
   （或你的主域名）。
2. **CDN 域名是否真的可访问。** `curl -I https://cdn.xxx/md2card/js/<真实文件名>`。
3. **OBS 上文件是否真的传上去了。** `obsutil ls obs://fishdream/md2card/js/`。

### Q2. 刷新某个前端路由（如 `/system/user`）报 404

Nginx 的 `try_files $uri $uri/ /index.html;` 没生效。检查：

```bash
nginx -t && nginx -s reload
curl -I https://fishdream.xyz/system/user     # 应为 200
```

### Q3. 报 `Unexpected token '<'` 或 `Failed to load module script`

浏览器把 HTML 当成 JS 执行了 —— 通常是 `/js/xxx.js` 返回了 index.html 的内容。

本项目的 `nginx.conf` 已显式让 `/js/`、`/css/` 等路径返回 **404**（而不是兜底到 index.html），
就是为了避免这个坑。若你改过 nginx 配置，请保留这几条 `location ^~`。

根本原因通常是**用户手里有旧的 index.html**：强刷（Ctrl+Shift+R）即可。
长期方案是确认 `index.html` 的 `Cache-Control` 确实是 `no-cache`。

### Q4. 首次访问还是很慢

首屏必须下载的量（实测，gzip 后）：

| 文件 | gzip |
|---|---|
| `index.html` | ~2.3 KB ← 走 1M 服务器 |
| `js/index.*.js` | ~93 KB |
| `js/vendor-react.*.js` | ~66 KB |
| `js/vendor-semi.*.js` + `css/vendor-semi.*.css` | ~550 KB |
| `css/index.*.css` | ~5.7 KB |

> `vendor-semi` 偏大（476KB gzip）是 Semi Design 的特性：
> 它的 `package.json` 把入口 `lib/es/index.js` 声明为有副作用，导致 Rollup
> 无法把未使用的组件摇掉（已实测：强制 `moduleSideEffects: false` 后产物 hash 不变）。
> 想进一步压缩只能做**组件级懒加载**：把 `src/Layout` 也改成 `React.lazy`，
> 让 Semi 的首屏只保留 `LocaleProvider` 等必要部分。

若远大于上表，检查是不是有人往 `manualChunks` 里加了东西 —— 见 `vite.config.ts` 顶部注释。

### Q5. 构建报 `ENOENT: mkdir 'dist\https:\...\monacoeditorwork'`

你换回了 `vite-plugin-monaco-editor`。该插件把用于浏览器 URL 的 `base`
当成本地磁盘路径，在绝对 URL 的 base 下必然崩。
本项目已用 `build/plugin-monaco-workers.ts` 替代，不要改回去。

### Q6. `obsutil` 报 `-meta` 参数不支持

obsutil 版本过旧，升级到最新版。临时可用控制台给对象批量设置元数据。

### Q7. 服务器上还留着旧的 JS/CSS 文件

它们已经没人访问了（新 index.html 全部指向 CDN），可以直接删：

```bash
cd /usr/share/nginx/html
ls            # 确认只剩 index.html 及必要文件
```

### Q8. 上传**大文件**时报 `SecurityError: Failed to construct 'Worker'`

```
Uncaught (in promise) SecurityError: Failed to construct 'Worker':
  Script at 'https://fishdream.obs.cn-north-4.myhuaweicloud.com/md2card/assets/worker-xxxx.js'
  cannot be accessed from origin 'https://fishdream.xyz'.
  at spawnWorker (upload.xxxx.js)
  at ensureSlicing (upload.xxxx.js)
```

**根因**：动静分离把 `build.base` 设成了 CDN 的**绝对地址**，于是切片 Worker 的脚本
地址也变成了 CDN 域名。而 Worker 构造器受**同源策略**硬约束（HTML 规范规定不同源直接
抛 `SecurityError`，**配 CORS 也没用**），页面在 `fishdream.xyz`、脚本在
`fishdream.obs…myhuaweicloud.com`，所以浏览器在发请求前就拒绝了。

小文件不走切片分支，因此这个报错**只在大文件上传时出现**，看着像偶发，其实必现。

**已修复**（`src/utils/Upload/spawnWorker.ts`）：用 Blob 代理规避同源限制 ——
`new Worker(blob:…)`，blob 内容只有一行 `importScripts("<CDN 绝对地址>")`。
Blob URL 继承页面自身的源（满足同源），而 `importScripts` 允许跨域，
脚本照样从 CDN 拉（Monaco worker 用的也是这套，见 `build/plugin-monaco-workers.ts`）。

⚠️ 三点不要动，否则会立刻复发（前两条都实际踩过）：

1. `spawnWorker.ts` 里 worker 地址必须用**带 query 的字面量 import**：
   ```ts
   import uploadWorkerScriptUrl from './worker.ts?worker&url';
   ```
   Vite 在构建期就把它解析成 CDN 绝对地址字符串，运行时零探测。
2. **不要**再出现 `new Worker(new URL('./worker.ts', import.meta.url))` 这种写法。
   构建后那个 URL 是跨域的，一构造就抛 `SecurityError`（就是本 bug 本身）。
   曾经拿它当"探针"取 `scriptURL`，结果每次进页面都刷三条
   `[upload-worker] …降级为主线程切片` 告警，功能反而被降级；
   同样地，单独一行的 `new URL('./worker.ts', import.meta.url)` 会被 Vite 当成
   **普通静态资源**内联成 `data:video/mp2t;base64,<TS 源码>`。
3. `vite.config.ts` 里的 `build.worker.format: 'iife'` 不能改成 `'es'`
   —— `importScripts` 只能加载经典脚本。

> 常见疑问：**要不要把这 10KB 的 worker 放到自己服务器上？**
> 不需要。它在 CDN 上、带 contenthash、命中强缓存，跨域问题由 Blob 代理解决；
> 放到 1Mbps 源站反而每次冷启动都占服务器带宽，还要额外维护路由与部署脚本。

**验证方法**（改了这段代码后请照做）：DevTools 里看大文件上传时是否请求了
`.../assets/worker-*.js`；正常情况控制台**一条告警都没有**。
若看到 `[upload-worker] worker 脚本未能加载，降级为主线程切片`
说明 CDN 上的 worker 产物缺失或没同步上去，重新部署一次即可。

### Q9. 上传时报 `分片 N 上传失败: canceled`

不是本次改动引入的。引擎在某个分片重试耗尽后会 `abortTask()`，
**连带取消同一任务里其他正在传输的分片**，于是其他分片记为 `canceled`。
真实原因看**第一个**报错的分片（`task.error` 里 `分片 N` 最小的那个）。
如果确认是网络抖动导致，可调大 `UploadEngine` 的 `retries`（默认 3）。

---

## 八、回滚

产物文件名带 contenthash，所以回滚很干净：

1. **回滚前端**：本地 `git checkout <上一个正常提交>` → `build.cmd`。
   OBS 默认不删旧文件，所以旧版本的 JS/CSS **还在**，回滚后立刻可用。
2. **回滚 Nginx**：`cp nginx.conf.bak nginx.conf && nginx -t && nginx -s reload`。
   改配置前先备份：`cp nginx.conf nginx.conf.bak`。

---

## 九、上线验证清单

- [ ] 强刷 https://fishdream.xyz:10443/ ，Network 里 **JS/CSS 全部来自 CDN 域名**
- [ ] 直接访问 https://fishdream.xyz:10443/system/user 并刷新，**不是 404**
- [ ] 首次访问总下载量 ≈ 640KB（gzip）
- [ ] 二次访问（强缓存命中）≈ 2.3KB（只有 index.html）
- [ ] 首页骨骼屏在 HTML 到达后**立刻**出现（不等 JS）
- [ ] 页面滚动到底部，ECharts 模块才发起请求（组件级懒加载生效）
- [ ] 打开 `/editor`，ECharts/Monaco 之外的页面**没有**额外下载 Monaco
- [ ] 防盗链三条 `curl` 测试符合预期（200 / 403 / 200）
- [ ] CDN 用量封顶与告警已配置
- [ ] `/prod-api/` 接口正常（Nginx 归一化到后端 `/v1/**`），响应头带 `X-Cache-Status`
- [ ] `https://api.fishdream.xyz:10443/readyz` 连通、`…/mini/health` 走团购后端 :9527
- [ ] 弱网模拟（Chrome DevTools → Slow 3G）下不会疯狂预取

---

## 十、端口迁移：80/443 → 10080/10443（家庭宽带必读）

> **现状（2026-10-25 已实施）**：站点跑在 `192.168.1.36`（Ubuntu 26.04 + nginx 1.28.3），
> 公网只有 **IPv6**（ddns-go 定时把 `240e:` 地址写成 AAAA），电信封禁 80/443。
> 因此对外端口改为：HTTP **10080** → 301 → HTTPS **10443**。
> 后端 8899（鱼梦主服务）/ 8900（鱼梦记账）/ 9527（社区团购）**保持原端口不变**，只监听本机。
>
> ⚠️ 本文档步骤 3、步骤 4 里出现的 `1.94.246.32` / `/usr/local/nginx/conf/nginx.conf`
> 是旧云服务器的写法，在这台机器上**都不适用**：主机是 `192.168.1.36`，配置在
> `/etc/nginx/nginx.conf`，用 `systemctl reload nginx`。

### 10.1 本次改了什么

| 位置 | 内容 |
|---|---|
| 服务器 `/etc/nginx/nginx.conf` | `listen 10080` / `listen 10443 ssl`（各含 `[::]` IPv6）；HTTP 跳转补 `:10443` |
| 本地 `nginx.conf` | 先从服务器同步（含 `user www-data`、IPv6、`bookkeeping` 子域、8900 上游），再改端口 |
| `.env.dev` | `VITE_SERVICE_BASE_URL=https://api.fishdream.xyz:10443/v1` |
| 前端绝对链接 | `src/pages/Auth/modules/LoginForm.tsx` 官网入口补 `:10443` |
| 防火墙 | `ufw allow 10080/tcp`、`ufw allow 10443/tcp`（80/443 规则可保留，已无监听） |

### 10.2 日常改配置的流程

```bash
# 1) 先从服务器拉最新的（不要直接改本地旧版，否则会丢 bookkeeping 等块）
scp root@192.168.1.36:/etc/nginx/nginx.conf ./nginx.conf

# 2) 本地改完再传回去，务必先备份
ssh root@192.168.1.36 "cp -a /etc/nginx/nginx.conf /etc/nginx/nginx.conf.bak.$(date +%Y%m%d-%H%M%S)"
scp ./nginx.conf root@192.168.1.36:/etc/nginx/nginx.conf

# 3) 校验 + 热加载（-t 不通过就不要 reload）
ssh root@192.168.1.36 "nginx -t && systemctl reload nginx"
```

回滚：`cp -a /etc/nginx/nginx.conf.bak.<时间戳> /etc/nginx/nginx.conf && nginx -t && systemctl reload nginx`

### 10.3 验证

```bash
curl -I  http://fishdream.xyz:10080/                  # 301 → https://fishdream.xyz:10443/
curl -I  https://fishdream.xyz:10443/                 # 200，证书校验通过
curl     https://api.fishdream.xyz:10443/readyz        # {"checks":{"database":"up"},"status":"ready"}
curl     https://api.fishdream.xyz:10443/v1/ad/list    # 200
curl     https://api.fishdream.xyz:10443/mini/health   # 需 9527 在跑，否则 502
curl     https://bookkeeping.fishdream.xyz:10443/healthz
```

服务器侧自查：

```bash
ss -lntp | grep -E '10080|10443'     # 应看到 nginx 同时监听 IPv4/IPv6
ufw status | grep -E '10080|10443'
nginx -T | grep -E 'listen .*(10080|10443)'
```

### 10.4 ⚠️ 微信小程序与 443 的硬限制

微信小程序**正式版只允许 https 443**，带端口的域名过不了「服务器域名」校验
（开发者工具报“不在以下 request 合法域名列表中”）。两条路：

- **开发/体验版**：开发者工具 → 详情 → 本地设置 → 勾选
  「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」，
  即可直连 `https://api.fishdream.xyz:10443/mini`。
- **正式版**：必须让 `https://api.fishdream.xyz`（443）回源到本机 10443，三选一：
  1. **CDN 回源（推荐）**：华为云 CDN 绑定 `api.fishdream.xyz`，源站填
     `https://api.fishdream.xyz:10443`；443 在 CDN 终结，回源走 10443。
  2. **隧道**：frp / cloudflared / tailscale funnel，把公网 443 映射到 `127.0.0.1:10443`。
  3. **申请放行端口**：家宽一般不给开 80/443；要稳定就走云服务器。

小程序侧 baseURL 对应改：

| 环境 | baseURL |
|---|---|
| 开发/体验（跳过域名校验） | `https://api.fishdream.xyz:10443/mini` |
| 正式（CDN/隧道接 443） | `https://api.fishdream.xyz/mini` |

### 10.5 其他注意

- 本机 `192.168.1.36` 走的是 **IPv6 公网**，Windows/手机必须支持 IPv6 才能访问；
  纯 IPv4 网络访问不了（这是当前架构的硬约束，不是 nginx 的问题）。
- 后端 8899 / 8900 现在监听 `0.0.0.0`，且 ufw 对 Anywhere 放行。若路由器/防火墙
  把这两个端口也映射出去，等于绕过 nginx 直连后端，建议在 ufw 里限制为内网网段。
- `certbot` 的 HTTP-01 续期需要公网 80，现已被封；证书请改用 **DNS-01** 或手动续期，
  否则到期后 10443 会证书告警。
