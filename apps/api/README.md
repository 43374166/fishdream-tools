# FishDreamGo 后端

FishDream（md2card 前端）的后端服务：Gin + GORM + MySQL + 华为云 OBS。
提供系统管理（菜单/字典/部门/角色/用户）、工厂订单工艺计算、大文件分片上传与文件库、
激活码签发（ECDSA P-256）、大屏数据、性能监控 WebSocket。

> 本 README 面向接手维护的人。**部署到生产前请务必先读「安全基线」一节。**

---

## ⚠️ 从旧版本升级（拉取本次重构后必读）

本次整改把 `.env` **从 git 跟踪中移除**（它含真实密钥，本就不该入库）。
git 会把这次「删除」应用到工作区，因此：

1. **`git pull` / 合并前先备份 `.env`**，否则本地 `.env` 会直接消失，
   表现为启动报 `必填配置缺失: JWT_SECRET`。
   恢复方式：以 `.env.example` 为模板重建。
2. 程序入口从 `cmd/main.go` 变为 **`cmd/server/`**：
   - 旧命令 `go build ./cmd/main.go` / `go build ./cmd` 已失效，改用 `go build ./cmd/server`
   - 三个 `build_*.cmd` 已同步修正；`air` 配置也已更新，无需手动改
3. 新增必填项 `JWT_SECRET`（≥32 字节），缺失时**启动直接失败**（不会带病运行）：
   ```bash
   openssl rand -base64 48
   ```
4. 生产环境请在服务器 `.env` 补上 `APP_ENV=production` 与 **`DB_AUTO_MIGRATE=false`**：
   该项默认 `true`，开着它启动会对线上表执行 ALTER（GORM 不会删列也无法回滚）。
   仅告警不阻断，但请务必改掉。
5. 权限收紧：启用 RBAC 后，**没有角色的账号登录后菜单为空**
   （旧版本所有登录用户都能看到全部菜单，那正是被修掉的越权问题）。
   处理方式见 6.3。

---

## 1. 技术栈与环境要求

| 项 | 版本/说明 |
|---|---|
| Go | 1.24+（`go.mod` 声明 1.24.0） |
| MySQL | 5.7 / 8.0（开发环境用的是 8.0） |
| 前端 | `../md2card`（React + Vite，dev 端口 8888，代理到后端 8899） |
| 热重载 | [air](https://github.com/air-verse/air)（`make init` 安装） |
| 对象存储 | 华为云 OBS（可选；未配置时自动回落本地磁盘） |

---

## 2. 快速开始

```bash
# 1) 安装开发工具（air / golangci-lint / govulncheck）
make init

# 2) 准备配置：复制模板并按需填写（.env 已被 .gitignore 忽略，不会入库）
cp .env.example .env
#   必填：JWT_SECRET（>=32 字节随机串，生成：openssl rand -base64 48）
#         DB_HOST / DB_USER / DB_PASSWORD / DB_NAME

# 3) 初始化本地开发数据库（建库 + 导入 sql/*.sql）
make db-init

# 4) 启动（热重载）
air
```

启动成功后：

| 地址 | 说明 |
|---|---|
| `http://127.0.0.1:8899` | 后端 API（前端 `../md2card` 的 dev 代理指向这里） |
| `http://127.0.0.1:8899/healthz` | 存活探针 |
| `http://127.0.0.1:8899/readyz` | 就绪探针（含数据库 ping） |
| `http://127.0.0.1:8899/metrics` | Prometheus 文本指标 |

### 本地联调小工具

```bash
# 生成一个 access token（与主程序共用 JWT_SECRET，免去手工拼 JWT）
go run ./cmd/dbtool -token -uid 1

# 创建用户或重置密码（离线应急改密，需要数据库凭据）
go run ./cmd/dbtool -ensure-user -username admin -password "YourPassw0rd"

# 检查数据库连通性与表清单
go run ./cmd/dbtool -check

# 清理「已下线功能」遗留的孤儿菜单与角色授权（幂等，可重复执行）
go run ./cmd/dbtool -cleanup-menus -dry-run   # 先预览将删除哪些行
go run ./cmd/dbtool -cleanup-menus            # 确认后执行
```

---

## 3. 目录结构（对标 Go 官方布局）

官方指南：[Organizing a Go module](https://go.dev/doc/modules/layout) —— 服务器型项目
把业务包放在 `internal/`，命令放在 `cmd/`。

```
fish-dream-go/
├── cmd/                       # 可执行程序（官方布局：命令集中在 cmd/）
│   ├── server/                #   主服务（只做装配：配置→日志→存储→DB→认证→路由→启停）
│   ├── dbtool/                #   开发/运维工具（建库、连通检查、发令牌、改密、清理孤儿菜单）
│   └── license-cli/           #   激活码签发与自检
├── internal/                  # 全部服务端代码（官方布局：逻辑放 internal/）
│   ├── platform/              #   基础设施（无业务语义，可跨领域复用）
│   │   ├── config/            #     唯一配置来源 + 启动校验 + 脱敏摘要
│   │   ├── logger/            #     log/slog 结构化日志 + context 透传
│   │   ├── database/          #     GORM 连接/连接池/事务/健康检查
│   │   ├── httpx/             #     统一响应封装 + 安全分页解析
│   │   ├── auth/              #     JWT(v5)、权限加载、登录校验、RBAC 初始化
│   │   ├── storage/           #     文件存储抽象（OBS 优先，回落本地）
│   │   └── observability/     #     健康检查、Prometheus 指标、请求ID + 访问日志
│   ├── bootstrap/             #   启动期迁移与幂等种子数据
│   ├── order/                 #   工厂订单（含工艺计算）
│   ├── file/                  #   分片上传、文件库、回收站
│   ├── auth/                  #   登录 / 微信登录 / 刷新令牌
│   ├── user/                  #   个人资料、改密、头像
│   ├── license/               #   激活码签发与验签
│   ├── menu/                  #   菜单与动态路由树
│   ├── dict/                  #   字典类型与字典数据
│   ├── system/                #   部门 / 角色 / 系统用户
│   ├── dashboard/             #   包纱智造大屏
│   ├── realtime/              #   性能监控 WebSocket
│   ├── middleware/            #   认证、鉴权、限流、CORS
│   ├── routes/                #   路由表（权限集中声明处）
│   ├── models/                #   跨领域共享实体（system 实体、签发 payload）
│   └── utils/                 #   激活码密码学、OBS SDK 封装、上传辅助
├── conf/                   # 仅放签发私钥（无 Go 代码，私钥不入库）
├── sql/                       # 初始化 SQL（后续由 migrations/ 版本化脚本替代）
└── deploy/                    # systemd unit 与部署说明
```

> 迁移已全部完成：`controllers/`、`database/`、`conf/`（原 Go 兼容层）均已删除，
> 所有服务端代码位于 `internal/`，命令位于 `cmd/`，与
> [go.dev/doc/modules/layout](https://go.dev/doc/modules/layout) 的 server 项目建议一致。
> 81 个 Go 文件 / 13062 行（不含测试文件；仓库当前没有单元测试，见第 9 节）。

### 领域分层约定（以 `internal/order` 为准）

| 层 | 职责 | 禁止 |
|---|---|---|
| `handler.go` | 解析参数、调用 service、封装响应 | 出现 SQL、出现业务规则 |
| `service.go` | 业务规则、归属校验、事务边界 | 依赖 gin |
| `repository.go` | 全部 SQL | 出现 HTTP 概念 |
| `model.go` / `dto.go` | 实体与请求响应结构 | 混入业务逻辑 |
| `calc.go` | 纯计算 | 依赖 DB/HTTP |

---

## 4. 配置

**所有配置集中在 `internal/platform/config`，业务代码禁止直接 `os.Getenv`。**
完整清单见 [`.env.example`](.env.example)，其中带「★」的为必填，缺失时启动直接失败（fail-fast）。

优先级：**真实环境变量 > `.env` 文件**（生产建议用 systemd `EnvironmentFile=` 或容器 Secret 注入）。

关键项：

| 变量 | 默认 | 说明 |
|---|---|---|
| `APP_ENV` | development | production 会关彩色日志、日志转 JSON |
| `APP_PORT` | 8899 | 前端 dev 代理指向该端口 |
| `DB_*` | — | 数据库连接；`DB_MAX_OPEN_CONNS` 默认 50 |
| `DB_AUTO_MIGRATE` | true | **生产建议 false**，改用 `migrations/` 版本化脚本 |
| `JWT_SECRET` ★ | — | ≥32 字节；轮换后所有登录态失效 |
| `JWT_ACCESS_TTL` / `JWT_REFRESH_TTL` | 2h / 168h | 令牌有效期 |
| `RBAC_ENABLED` | true | 接口级鉴权开关（应急可关，等同历史行为） |
| `SUPER_ADMIN_USERNAMES` | admin | 启动时确保这些账号拥有超管角色 |
| `CORS_ALLOW_ORIGINS` | — | 来源白名单；**生产留空会启动失败** |
| `TRUSTED_PROXIES` | — | Nginx 之后必须配置，否则限流会把所有请求算到一个 IP |
| `MAX_UPLOAD_SIZE` / `CHUNK_SIZE` | 100MB / 5MB | 分片大小需与前端 `VITE_CHUNK_SIZE` 一致 |
| `LOGIN_ENCRYPT` | true | 登录口令传输加密总开关；关闭时 `/auth/login-key` 返回 `algorithm=none`，前端自动降级明文 |
| `LOGIN_KEY_ROTATE` | 30m | 登录加密 RSA 密钥轮换周期（同时也是防重放的密文可用窗口） |
| `LOGIN_ENCRYPT_REQUIRED` | false | 是否拒绝明文口令。默认放行并打 warn，等日志里没有 warn 了再打开 |
| `UPLOAD_TMP_DIR` | ./tmp/uploads | 必须在静态目录之外（否则未完成分片会被公网下载） |
| `OBS_*` | — | 未配置时文件存本地磁盘 |

---

## 5. 前端契约（改动前必读）

前端 `md2card` 通过 Vite 代理（`/dev-api` → `http://127.0.0.1:8899`，前缀被 rewrite）访问本服务。
以下约定**已固化在代码里，改动即破坏前端**：

0. **接口版本前缀 `/v1`**：所有业务接口都挂在 `routes.APIPrefix`（= `/v1`）之下，
   例如 `POST /v1/auth/login`、`GET /v1/ad/list`、`WS /v1/ws/performance`。
   运维端点（`/healthz`、`/readyz`、`/metrics`）与静态文件（`/uploads`）不带版本前缀。
   前端与官网仍按老习惯请求 `/dev-api/**`、`/prod-api/**`，由代理归一化到 `/v1/**`
   （见 `../md2card/nginx.conf`），因此**前端代码不需要感知版本号**；
   直连 `api.fishdream.xyz` 的客户端请显式使用 `/v1/**`。

1. **HTTP 必须 2xx**：前端 `validateStatus` 只放行 200–299/304；因此业务错误统一用
   `HTTP 200 + body.code != 200`，只有「登录态失效」才返回 **HTTP 401**（触发登出弹窗）。
2. **成功判定**：`body.code === 200`（字符串比较，数字 200 亦可）。
3. **失败文案取 `msg`**（不是 `message`）。
4. **列表接口**：数据放顶层 `rows`，总数放顶层 `total`。
   ⚠️ 非列表接口**绝不能**出现顶层 `rows`（`rows` 为真值会切换前端解包层级，导致 `data.xxx` 取不到）。
5. **Token**：登录返回 `data.token`（带 `Bearer ` 前缀），前端原样存 localStorage 并放在
   `Authorization` 头回传；后端两种形式都接受。
6. **不要返回 `9999/9998/3333`**：前端会「重放请求」且没有刷新接口，会无限递归。
7. 分页参数名 `pageNum`/`pageSize`，排序 `orderByColumn`/`isAsc`。
8. 大文件上传只使用 `/file/*` 系列；全文 hash 算法为
   `md5(按序拼接各分片 md5 的十六进制串)`，**不要改成 SHA-256**（前端 spark-md5 已固定）。
9. Dashboard 的字段是 **snake_case**，其余模块是 camelCase，不要「统一」。
10. **登录口令加密**（见 6.1.1）：前端登录前会 `POST /v1/auth/login-key` 取公钥，
    然后把 `password` 换成 `base64(RSA-PKCS#1v1.5(UTF-8 明文))` 并带上 `keyId`。
    服务端两种形式都接受；**不能用「password 是否像 base64」来自动识别**（base64
    字符集覆盖绝大多数明文口令），判定依据是 `keyId` / `key` / `encrypted` 字段。

---

## 6. 安全基线

### 6.1.1 登录口令传输加密（本轮新增）

HTTPS 保护链路，但 TLS 终止点之后的每一层仍能看到明文口令：Nginx access log
（开了 postdata 就会记 body）、WAF、网关请求镜像、APM 里被采集的请求体 ——
这些往往长期留存且权限更宽松。因此口令在应用层再加密一次。

```
前端                                   后端
 │  POST /v1/auth/login-key             │
 │ ────────────────────────────────────►│  返回当前公钥（PKIX PEM）+ keyId + expiresIn
 │ ◄────────────────────────────────────│
 │  password = base64(                  │
 │    RSA-PKCS#1v1.5(UTF-8 明文) )      │
 │  + keyId                             │
 │  POST /v1/auth/login ───────────────►│  用 keyId 选私钥解密 → bcrypt 校验
```

- 私钥**只在服务端内存**，按 `LOGIN_KEY_ROTATE`（默认 30m）轮换，旧密钥只多留一轮
  用于在途请求；**前端产物里没有任何私钥**。
- 这与常见的「前端内置固定 RSA 密钥对」有本质区别：那种方案把私钥随 JS 一起发给
  所有人，只能算混淆。本项目原先的 `.env` 里就躺着一把 `VITE_APP_RSA_PRIVATE_KEY`，
  已删除（顺带说：那把 512 位的公钥 Go 侧本来也解不了）。
- 轮换同时是**防重放**手段：抓到的密文最多在「本轮 + 上一轮」窗口内可用。
  需要更严格可再加 nonce 缓存，当前没做（登录限流 + 失败锁定是兜底）。
- 前端在「公钥取不到 / 服务端未启用」时会**降级为明文提交**，不让加密本身成为
  登录的单点故障；`LOGIN_ENCRYPT_REQUIRED=true` 可改成硬性拒绝。
- 实现：`internal/platform/cryptoutil`（密钥环）、`internal/auth/handler.go`
  （resolvePassword），前端 `md2card/src/api/Auth/loginCrypto*.ts`。
- 注意：`VITE_APP_ENCRYPT`（整包 AES + RSA 换密钥）是另一套机制，**后端从未实现
  对应解密**，开启后所有 POST/PUT 都会 400；登录加密不依赖它，保持 `N`。

### 6.1 本轮整改已修复

- 凭据全部外置到环境变量；删除了代码中硬编码的 JWT 密钥、数据库口令、微信 AppSecret、OpenAI Key
- 移除已废弃且带 CVE-2020-26160 的 `dgrijalva/jwt-go`，改用 `golang-jwt/jwt/v5`，
  校验算法白名单，access/refresh 分离，支持按用户吊销
- 新增接口级 RBAC（角色→菜单→权限标识），用户/角色/部门管理限定超管；
  修复「任意登录用户可重置他人密码」「可自我提权」「用户列表泄露密码哈希」
- 修复 ORDER BY 列名注入（白名单）、删除订单退化为全量删除、菜单自引用导致栈溢出、
  字典空值条件返回全表、上传路径穿越
- 限流：修正中间件注册顺序（原先公开接口完全不限流）、修复数据竞争与失效的每 IP 限流
- WebSocket：来源校验、读写超时、帧大小上限、单写者、panic 恢复
- 上传：临时目录移出静态目录、单文件/单分片/分片数上限、唯一临时名与原子落盘、OBS 单例

### 6.2 上线前必须人工完成（代码无法代劳）

1. **轮换所有曾以明文进入 git 的凭据**：数据库口令、OBS AK/SK、微信 AppSecret、
   JWT_SECRET；并清理 git 历史（`git filter-repo`）。
2. `sql/Dump*.sql` 中含真实账号数据（bcrypt 哈希、邮箱、手机号），
   请从仓库与历史中移除，后续 dump 必须脱敏。
3. 生产 `.env` 至少设置：`APP_ENV=production`、`JWT_SECRET`、`CORS_ALLOW_ORIGINS`、
   `TRUSTED_PROXIES`、`DB_AUTO_MIGRATE=false`。
4. MySQL 不要用 root 且不要对公网开放；按最小权限建库账号。
5. 部署后确认 `/readyz` 返回 200，并把 `/metrics` 接入监控。

### 6.3 排障：登录后侧边栏空白 / 路由查询返回空

**现象**：能登录成功，但前端侧边栏没有任何菜单；直接请求 `/system/user/getRoutes`
返回 `{"code":200,"rows":[]}`（HTTP 200 且不报错）。

**原因**：启用 RBAC 后，菜单是按「用户 → 角色 → 菜单」授权出来的。
**没有任何角色的账号拿到的菜单树就是空的**——这是改造前后最大的行为差异：
改造前所有登录用户都能看到全部菜单（那正是被修掉的越权问题），
改造后必须显式授权。

**启动日志会直接点名**（不用猜）：

```
WARN 以下账号未分配任何角色，登录后将看不到任何菜单（也无法调用业务接口）。
     处理方式：把它们加入 SUPER_ADMIN_USERNAMES 后重启，或在「用户管理 → 分配角色」中授权
     usernames=linglei,devtest
```

**三种处理方式**（任选其一）：

1. 把账号加进 `.env` 的 `SUPER_ADMIN_USERNAMES`（逗号分隔）后重启 —— 启动时会自动授予超管角色：
   ```dotenv
   SUPER_ADMIN_USERNAMES=admin,linglei
   ```
2. 用超管登录后台 →「用户管理 → 分配角色」给该账号选一个角色。
3. 直接写库（应急）：
   ```sql
   INSERT INTO sys_user_role (user_id, role_id)
   SELECT u.id, r.role_id FROM sys_users u, sys_role r
   WHERE u.username = 'linglei' AND r.role_key = 'superadmin';
   ```

> 若你的库沿用了历史的 2 号超管角色，可保持 `SUPER_ADMIN_ROLE_IDS=2`（默认值）——
> 该配置里的角色 ID 同样被视为超级管理员，无需迁移数据。

### 6.4 排障：连线上库启动失败（`Duplicate column name`）

**现象**：接线上库启动时 `ALTER TABLE ... ADD <列名>` 报错并退出，例如：

```
Error 1060 (42S21): Duplicate column name 'owner_id'
ALTER TABLE `file_info` ADD `owner_id` bigint NOT NULL
```

**原因**：库里已有这张表，但**列名的大小写与模型不一致**。
早期版本的模型没写 `column` 标签，而 GORM 开着 `NoLowerCase: true`，
于是旧库里的列是首字母大写的 `OwnerID`；模型后来改成 snake_case 的
`owner_id`。MySQL 的列名**大小写不敏感**（查询 `SELECT owner_id` 打 `OwnerID` 列完全正常），
但 GORM 比对 `information_schema` 时**区分大小写**，于是认为缺列、发 `ADD COLUMN`，
MySQL 又按不敏感判定"已存在"而拒绝。

**处置**（2026-09 之后已内置容错，正常情况下不会再中断启动）：

1. 迁移现在是**逐表执行、失败继续**：某张表出问题不再连累 `file_info`/`license_records`。
2. 「列名仅大小写不同」会记为 WARN 并跳过该表，服务照常启动：
   ```
   WARN 表已存在同名但大小写不同的列，跳过该表的迁移（查询不受影响，可忽略） table=file_info
   ```
3. 想彻底消除提示，两条路任选：
   - 生产设 `DB_AUTO_MIGRATE=false`，表结构由 `sql/`/`migrations/` 的脚本管理（**推荐**）；
   - 或执行一次列名规范化：
     ```sql
     ALTER TABLE `file_info` CHANGE COLUMN `OwnerID` `owner_id` bigint NOT NULL;
     ```
4. 需要"迁移失败就拒绝启动"的严格模式：`DB_AUTO_MIGRATE_STRICT=true`。

### 6.5 排障：菜单可见但接口 403（权限标识格式）

菜单的 `perms` 是自由文本，历史数据里格式并不统一（现网实际存在 `xjfz:order:list`）。
路由守卫要求的是模块化标识，两端对不上就会出现"菜单看得见、接口全 403"。

守卫的匹配规则（`internal/platform/auth.Principal.Can`）：

| 用户拥有的 perms | 能否通过 `order:*` 守卫 |
|---|---|
| `order:*` / `order:list` / `xjfz:order:list` / `*:order:*` | ✅ 能 |
| `xjfz:orderx:list`（不是同一段） | ❌ 不能 |
| `*:*:*` | ✅ 能（等价超管） |

也就是说：**只要该角色在 `sys_menu.perms` 里带了 `order` 这一段，就能访问订单模块**。
若想收紧到"只能看列表"，需要在路由层细化到 `order:list` 这类具体动作（当前路由表是按模块整组授权的）。

推荐（非必须）把 `sys_menu.perms` 统一为下表，便于后续细化：

| 模块 | 推荐 perms |
|---|---|
| 订单 | `order:*` |
| 文件库 / 上传 | `file:manage:*` / `file:upload:*` |
| 激活码签发 | `license:*` |
| 菜单 / 字典 | `system:menu:*` / `system:dict:*` |
| 部门 / 角色 / 用户 | `system:dept:*` / `system:role:*` / `system:user:*` |

### 6.6 已下线功能的残留清理（孤儿菜单）

**背景**：前端删除功能时后端包会一起删掉，但 `sys_menu` 里的菜单行不会——
它既存在于库里，也存在于 `sql/Dump*.sql` 种子数据里。残留菜单的后果是侧边栏
点进去 404。已下线功能清单见 `cmd/dbtool/main.go` 的 `removedMenuComponents`。

清理方式（幂等，只命中这些功能自己的菜单，并连带其子菜单与角色授权）：

```bash
go run ./cmd/dbtool -cleanup-menus -dry-run   # 预览将删除哪些行
go run ./cmd/dbtool -cleanup-menus            # 确认后执行
```

线上没有 mysql 客户端时同样可用 `dbtool` 二进制（只需 `.env` 里的数据库凭据）。

### 6.7 已知遗留（有意保留，需前后端一起改）

- 文件库是**全站共享**资源库（前端 FilePicker 依赖），未按上传者隔离；
  访问控制依赖 `file:*` 权限。`file_info.owner_id` 已记录上传者，便于后续收缩。
- 秒传/去重仍使用 MD5（前端算法固定），存在理论碰撞风险，已记录待前后端同步升级。

---

## 7. 常用命令

```bash
make help         # 列出全部命令
make fmt          # gofmt -s -w .
make fmt-check    # 格式检查（CI 同款）
make vet          # go vet ./...
make lint         # golangci-lint（配置见 .golangci.yml）
make test         # 编译校验（当前无测试文件，输出 no test files）
make test-race    # 竞态检测（CI 必开）
make cover        # 覆盖率（无测试时会提示无数据）
make build        # 构建当前平台
make build-linux  # 交叉编译 Linux amd64
make run          # 直接运行
make air          # 热重载
make db-init      # 初始化本地库
make check        # fmt-check + vet + test（提交前门禁）
```

> Windows 上没有 make 时，直接执行对应的 `go` 命令即可；`build_*.cmd` 是历史部署脚本。

---

## 8. 观测与排障

- **日志**：`log/slog` 结构化输出；每个请求带 `request_id`（优先复用前端 `X-Request-Id`）。
  排障时用 `request_id` 串起前端报错与后端日志。
- **指标**：`/metrics`（Prometheus 文本格式）——请求数/耗时按「路由模板 + 状态码」聚合，
  另有 goroutine、内存、GC、数据库连接池等指标。
- **探针**：`/healthz`（存活）、`/readyz`（就绪，DB ping 失败返回 503）。
- 慢 SQL：超过 `DB_SLOW_THRESHOLD`（默认 500ms）由 GORM 日志器输出。

---

## 9. 测试与 CI

**当前仓库只有一条契约测试**：`internal/routes/routes_test.go` 断言所有业务路由
都挂在 `/v1` 版本前缀下（并锚定 `POST /v1/auth/login`、`GET /v1/ad/list`、
`GET /v1/ws/performance` 等关键接口），防止以后新增路由时漏挂前缀。
其余 `_test.go` 仍按维护者决定移除（见 `05ef069`——如需恢复：
`git checkout 05ef069 -- '*_test.go'`）。

因此现在的质量保障是：

- **编译 + 静态检查**：`gofmt -s -l` / `go build ./...` / `go vet ./...` /
  `golangci-lint`（含 errcheck、staticcheck、noctx、bodyclose 等）
- **依赖漏洞**：`govulncheck`
- **运行时自检**：
  - `curl /readyz` —— 数据库连通性
  - `curl /healthz` —— 进程存活
  - `go run ./cmd/license-cli -selftest` —— 激活码签发/验签与 P-256 曲线自检
  - `go run ./cmd/dbtool -check` —— 建库脚本与表结构检查
  - 启动日志 —— 无角色账号、未找到超管角色、迁移异常都会显式告警
- CI（`.github/workflows/ci.yml`）：`go mod verify` → `gofmt` → `go vet` →
  `go test ./...`（无测试时仅做测试构建校验）→ 构建 → `golangci-lint` → `govulncheck`

> ⚠️ 没有测试意味着：工艺计算参数（`internal/order/calc.go` 的
> `feedRollerConstant` / `twistConstant` / `windingConstant` / 机型拉比修正等）、
> 权限匹配规则、上传分片哈希算法等**改动后不会被自动发现**。
> 这几处都是"改错了要到线上才知道"的位置，建议至少为它们补回测试（历史用例可直接取用）。

- `.golangci.yml` 初始刻意保守（只开能稳定通过的检查），后续可逐步打开 `gosec`/`gocritic` 等

---

## 10. 后续计划（尚未完成）

1. 把 `controllers/` 下剩余领域（system、user、auth、license、dashboard）
   按 `internal/order` 的分层范式迁移
2. 用版本化迁移（golang-migrate/goose）替代 GORM AutoMigrate
3. 数据模型时间字段由 `string` 改为 `time.Time`（需同步 DSN 的 `parseTime=true`，
   并保持接口时间格式不变）
4. 引入 Redis：令牌吊销、权限缓存、限流计数（当前为单实例内存实现）
5. 文件秒传升级为 SHA-256（需前后端同步）
