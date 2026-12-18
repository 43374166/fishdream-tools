# 部署工具（可视化面板）

一个 tkinter 写的部署面板，外观按 **Semi Design** 的设计语言做的：
主色 `#3370ff`、10px 圆角按钮、下划线式 Tab、克制的灰阶，尽量少的文字。

**右上角有「? 使用说明」按钮**，点开是内置的完整帮助弹框（支持复制全文）。

## 启动

```bat
:: 双击也行
scripts\run.bat

:: 或者
python scripts\deploy_tool.py
```

## 界面

打开程序会**自动连接默认服务器 `192.168.1.36`**（旧云服务器 1.94.246.32 已停用）。
默认走本机 SSH 密钥（`~/.ssh/id_ed25519` / `id_rsa` 等），**密码留空即可**，
已配置免密时上传不需要再输密码。

连接成功后自动探测，并**直接回填到输入框**（不再单独占一块「服务器环境」界面）：

- 站点根目录：按 `nginx -T` 里主域名（如 `fishdream.xyz`）的 server 块取 `root`，
  不会误拿到 `home.fishdream.xyz` 的 `home_html`
- SSL 导出目录：取证书所在目录（如 `/etc/nginx/ssl`）
- Let's Encrypt 的域名 / 证书名 / 导出文件名：取主域名
- nginx 版本、配置文件、服务状态同时打印到执行日志

需要重新探测时，点服务器卡片里的「重新检测」。

顶栏右侧是环境自检：`obsutil · node · ssh · paramiko`。
缺 obsutil 时启动会提示一次，上传卡片里也会出现「获取 obsutil」按钮，
可直接打开华为云官方下载页（Windows 直链会复制到剪贴板）。
支持 `tools/obsutil/`、PATH、用户目录，以及被改到 `D:\Downloads` 等位置的下载目录。

### Tab 1：构建 / 上传

| 卡片 | 内容 |
|---|---|
| **服务器** | 主机 / 端口 / 用户 / 密码(可选) / 站点目录 + 连接、断开、重新检测 |
| **构建 / 上传** | 开始构建、打开 dist、上传到 OBS、上传到服务器、一键部署、跳过构建 |
| **SSH 命令** | 命令输入框 + nginx 状态 / 重载 / 磁盘 三个快捷按钮 |
| **文件传输** | 本地、远程双栏；双击进目录；「上传 →」「← 下载」「刷新」 |

### 执行日志区

底部日志区**高度可拖拽**：把鼠标移到日志上方那条短横线上（光标变成 ↕），
上下拖动即可调整。

- 默认 240px（约 12 行），最后一行下方留了 33px 空白，不会看着像被切掉
- 拖过的高度会记到 `scripts/.deploy_tool.json`，下次打开保持
- 范围限制在 70px ~ (窗口高 - 180px)，不会把上面的内容挤没
- 按钮：**复制全部** / 清空 / 中止

### Tab 2：SSL 证书

顶部先选**方式**，下面显示对应的表单。

#### 方式 A：本地生成自签证书（`.crt` + `.key`）

在自己电脑上生成，**不需要联网、不需要连服务器**。

| 字段 | 说明 |
|---|---|
| 证书名 | 自己命名，决定文件名：`<证书名>.crt` / `<证书名>.key` |
| 域名 | 多个用逗号分隔，例如 `fishdream.xyz, www.fishdream.xyz, 192.168.1.36` |
| 有效期(天) | 默认 3650 天（10 年） |
| 密钥 | RSA 2048 / RSA 4096 / ECDSA P-256 |
| 组织(可选) | 写进证书的 O 字段 |

生成的文件在 `<项目根>/certs/`，点「打开目录」直接打开。

生成后：
- 右侧会显示**可直接粘进 nginx 的配置片段**，点「复制配置」即可
- 点「上传到服务器」把 `.crt` / `.key` 推到 `/etc/nginx/ssl/`，
  并自动把私钥权限设成 600（否则 nginx 会警告 key file is world-readable）

> ⚠️ **自签证书浏览器默认不信任**，访问会弹安全警告。要「绿锁」必须用下面的
> Let's Encrypt。
>
> 实现上用的是 Python 的 `cryptography`，**不需要装 OpenSSL**。
> 证书正确写了 SAN（SubjectAlternativeName）—— 现代浏览器完全忽略 CN、
> 只看 SAN，这是自签证书最常见的坑。IP 也会被正确识别并写成 IPAddress 类型。

#### 方式 B：Let's Encrypt（受浏览器信任的免费证书）

在服务器上通过 certbot 签发，需要先连接服务器。

> ### ⚠️ 关于"文件名"和"路径"——很多人误解，这里说清楚
>
> **certbot 输出的文件名是写死的 4 个，改不了：**
>
> ```
> cert.pem   chain.pem   fullchain.pem   privkey.pem
> ```
>
> 官方文档明确写了 certbot *没有* rename 功能（"certbot does not have an
> internal rename function"），也没有任何参数能改这几个名字。
>
> **你能控制的是两件事：**
>
> | | 字段 | 作用 |
> |---|---|---|
> | 目录名 | **证书名** = `--cert-name` | 决定 `/etc/letsencrypt/live/<证书名>/`；留空用第一个域名 |
> | 文件 | **导出为 .crt + .key** | 签发后把 `fullchain.pem` → `<文件名>.crt`、`privkey.pem` → `<文件名>.key`，放到你指定的**导出目录** |
>
> **验证方式（webroot / standalone / DNS-01）跟输出什么文件完全无关。**
> 三种方式产出的都是上面那 4 个固定名字，所以**都能**导出成 `.crt` / `.key`。
> （`.crt` / `.key` 只是文件名后缀，内容和 `.pem` 完全一样。）
>
> **导出用的是 `cp`（复制）不是 `mv`。** 原文件必须留在 `live/` 里 ——
> certbot 的自动续期依赖那条路径，移走或删掉会导致续期失败。
>
> 界面下方的实时预览会显示最终生成的两个路径。

| 方式 | 适用场景 | 特点 |
|---|---|---|
| **webroot**（推荐） | nginx 已在跑 | 不断服、可自动续期。要求 nginx 配了 `/.well-known/acme-challenge/`（本项目 `nginx.conf` 已含） |
| **standalone** | 没配 webroot 时 | 临时占用 80 端口，**签发期间网站短暂不可访问** |
| **DNS-01** | 要签通配符 `*.fishdream.xyz` | 需手动去 **华为云 DNS 控制台**加 TXT 记录。⚠️ 用 `--manual` 签的证书**不会自动续期** |

流程：先在 Tab 1 连接服务器 → 「检查环境」（没装 certbot 会问你要不要自动装）
→ 填域名邮箱 → 「申请证书」。

签发后：

```
原件（certbot 管理，续期用，别动）
  /etc/letsencrypt/live/<证书名>/fullchain.pem
  /etc/letsencrypt/live/<证书名>/privkey.pem

导出副本（可改名/换目录，nginx 指向这里）
  /etc/nginx/ssl/<文件名>.crt
  /etc/nginx/ssl/<文件名>.key
```

「续期测试」等价于 `certbot renew --dry-run`，用来提前发现问题。

## 依赖

| 依赖 | 必需性 | 说明 |
|---|---|---|
| Python 3.8+ | 必需 | 需自带 tkinter（Windows 官方安装包默认包含） |
| **cryptography** | 本地生成证书需要 | 纯 Python 轮子，**不用装 OpenSSL** |
| **paramiko** | 强烈建议 | 装了才能用 SSH 终端和远程文件浏览；没装则退化为系统 `ssh`/`scp` |
| obsutil | 上传 OBS 必需 | 放 `tools/obsutil/obsutil.exe` 即可，工具自动查找 |
| node | 构建必需 | 已在用 |

```bash
python -m pip install cryptography paramiko
```

`run.bat` 启动时会检查这两个可选依赖，缺了会提示怎么装。

## 配置文件

界面设置存到 `scripts/.deploy_tool.json`，下次打开自动带上。
**密码不保存** —— 每次启动重新输入。

想免密登录就配 SSH 密钥（推荐），配好后面板里**密码留空**即可：

```bash
ssh-keygen -t ed25519
type %USERPROFILE%\.ssh\id_ed25519.pub | ssh root@192.168.1.36 "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
```

## 与命令行的关系

面板和 `deploy.js` / `build.cmd` **共用同一套配置、同一套命令**，完全等价：

| 面板操作 | 等价命令行 |
|---|---|
| 一键部署 | `build.cmd` |
| 开始构建 | `build.cmd --no-deploy` |
| 上传到 OBS | `obsutil sync dist/ obs://fishdream/md2card/ ...` |

## 自检

```bash
python scripts/test_all.py          # 一把跑完下面 4 个套件，共 110 项检查
```

| 套件 | 覆盖内容 |
|---|---|
| `test_deploy_tool.py` | GUI 构建、配置读取、构建命令推导、OBS 参数、证书生成、帮助弹框（39 项） |
| `test_cert.py` | 证书内容深度校验：SAN、有效期、密钥匹配、输入清洗、路径穿越防护（20 项） |
| `test_nginx_cache.py` | **nginx 缓存决策模拟**：哪些请求会被缓存、会不会串号（22 项） |
| `check_nginx.py` | nginx.conf 结构自检：括号配对、变量引用、危险配置（29 项） |

全部不需要网络和服务器。

> ⚠️ `check_nginx.py` **不能替代服务器上的 `nginx -t`**。本机没有 nginx
> （WSL 无发行版、无 Docker），所以只做了结构性静态检查。
> 改完 nginx.conf 一定要在服务器上先 `nginx -t` 再 `nginx -s reload`。

## nginx API 缓存：为什么是白名单

`nginx.conf` 里的 API 缓存**默认不缓存任何接口**，只放行明确列出的公开接口：

```nginx
map $request_uri $api_cache_bypass {
    default   1;   # 1 = 跳过缓存（安全默认值）
    "~*^/(prod-api/|v1/)?(dict|geo|public|config|version|health)(/|$)"   0;
}
```

业务接口现在统一带 `/v1` 版本前缀（后端 `routes.APIPrefix`）：浏览器侧仍走
`/prod-api/**`，由 Nginx 归一化到后端 `/v1/**`；`api.fishdream.xyz` 则直接暴露
`/v1/**`（鱼梦后端 :8899）并把 `/mini/**` 原样转给团购后端 :9527。白名单里的
`(prod-api/|v1/)?` 让两种写法都能命中同一批公开接口。

**为什么不做成"黑名单"（默认缓存、列出不缓存的）**：

原来就是这么写的 —— 默认缓存一切，只排除 `auth|login|user/info` 等几个。
但缓存 key `$scheme$request_method$host$request_uri` **不含用户身份**，于是：

```
用户 A 请求 /order/list 拿到自己的订单  → 被缓存
用户 B 请求同一个 URI                  → 直接命中，拿到 A 的订单
```

这是实打实的越权数据泄露，而且日志上一切正常（`X-Cache-Status: HIT`）。

接口是会长出来的：**漏写一个新接口 = 一次泄露**；反过来漏写只是少省点带宽。
这个不对称决定了必须用白名单。

另外还有一道双保险 —— 只要请求带了任何身份标识（`Authorization` / `token` /
`X-Token` / `X-Access-Token` / cookie），**即使路径在白名单里也不缓存**。

同时**绝不能**写：

```nginx
proxy_ignore_headers Cache-Control Expires Set-Cookie;   # ❌ 危险
```

nginx 默认不缓存带 `Set-Cookie` 的响应；一旦 `ignore` 掉它，就会把带会话
Cookie 的响应缓存下来转发给别人，直接串号。现在只保留 `X-Accel-Expires`，
把缓存控制权交还给后端。

`test_nginx_cache.py` 就是按 nginx 的 map 语义把上面这些决策**逐条模拟验证**过的，
包括 `/prod-api/dict2`、`/dictionary` 这类前缀相近的伪造路径 ——
它们**不会**误命中白名单。

## 已知限制

- **不支持整目录下载**：远程文件树只能逐个文件下载。整目录请用 `scp -r`。
- **DNS-01 是交互式的，且不会自动续期**：certbot 会停下等你加 TXT 记录再回车。
- **大文件传输没有进度条**：上传/下载在后台线程跑，日志区只有开始/结束两行。
- **窗口按内容自动定高**：布局完成后会自动量出最高那一列并调整窗口高度。
  屏幕装不下时列内可滚动（自绘的极简滚动条，默认隐形，鼠标进入才出现）。
- **本机无法验证 nginx 语法**：`check_nginx.py` 只做结构检查，
  真正的 `nginx -t` 必须在服务器上跑。

