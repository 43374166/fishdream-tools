# 数据库同步脚本（云端 → 本地）

把云端 MySQL（`fd_website`）整库同步到本机 MySQL，用于本地开发时拿到一份和生产结构／数据都一致的库。

```
sync-db.cmd                      # 入口（双击也能跑），参数原样转给 scripts/sync-db.ps1
scripts/sync-db.ps1             # 全部逻辑
sync-db.local.env                # 本机（目标端）配置，已被 .gitignore 忽略
```

## 快速开始

```powershell
cd fish-dream-go

.\sync-db.cmd -DryRun     # 先看一眼计划：连哪台、哪个库、什么模式，不做任何改动
.\sync-db.cmd             # 真正同步（会先要求输入 yes 确认）
.\sync-db.cmd -Yes        # 跳过确认（脚本里/自动化里方便）
```

首次使用前请确认 `sync-db.local.env` 里的本机口令正确；MySQL 客户端（`mysql.exe` / `mysqldump.exe`）会自动探测，
也可以在该文件里用 `SYNC_MYSQL_BIN` 指定目录。

## 它做了什么

| 步骤 | 动作 |
| --- | --- |
| 1/5 | 读配置、探测 mysql 工具、校验云端与本机连通性（本机库不存在则按云端字符集自动创建） |
| 2/5 | 列出云端全部基础表，并提示本机独有的表（这些表**不会被动**） |
| 3/5 | `mysqldump` 云端库：一致性快照、不锁表、utf8mb4 |
| 4/5 | 导入本机库（中途任何一条 SQL 失败立即停止，不会留下半截数据） |
| 5/5 | 逐表 `COUNT(*)` 比对云端与本机，打印结果表 |

同步完成后本机库 = 云端库：**云端有而本机没有的表会被建出来，两边都有的表会被删表重建**。

## 参数

| 参数 | 说明 |
| --- | --- |
| `-Yes` | 跳过确认提示 |
| `-DryRun` | 只打印计划，不做任何改动（建议每次先跑一遍） |
| `-NoDrop` | 合并模式：不删表，改为 `REPLACE INTO` 覆盖同主键的行，本机独有的行保留 |
| `-SchemaOnly` | 只要表结构，不要数据 |
| `-DataOnly` | 只要数据，本机表结构原样保留 |
| `-KeepDump` | 保留生成的 `.sql` 快照到 `scripts/dump_<库名>_<时间戳>.sql` |
| `-DumpFile <路径>` | 不连云端，直接导入一个已有的 `.sql`（离线同步/回滚） |
| `-MysqlBinDir <目录>` | 指定 `mysql.exe` 所在目录 |
| `-TargetDb <库名>` | 同步到本机的另一个库（例如 `fd_website_dev`，不会动 `fd_website`） |
| `-SourceHost/-SourcePort/-SourceUser/-SourcePass/-SourceDb` | 覆盖云端连接信息 |
| `-TargetHost/-TargetPort/-TargetUser/-TargetPass/-TargetDb` | 覆盖本机连接信息 |
| `-EnvFile <路径>` / `-LocalEnvFile <路径>` | 指定配置文件 |
| `-Help` | 完整帮助 |

## 配置从哪来

**云端（source）**：自动读 Go 后端同目录的 `.env` / `conf/.env` 里的 `DB_HOST` / `DB_PORT` / `DB_USER` / `DB_PASSWORD` / `DB_NAME`。
两份 `.env` 都存在且 `DB_HOST` 不同时（本项目就是这种情况：根目录 `.env` 指向云端，`conf/.env` 指向本机），
脚本会**自动挑非本机的那一个**当云端；两边都是本机地址时会明确提示，此时请用 `-SourceHost` 或 `sync-db.local.env` 里的 `SYNC_SOURCE_HOST` 指定。

**本机（target）**：读 `sync-db.local.env`，优先级 `命令行参数 > SYNC_LOCAL_* > DB_LOCAL_* > 内置默认值`。
`SYNC_LOCAL_DB` 留空即与云端同名。

## 安全须知

- 生成的 `.sql` 快照包含生产数据（含 `sys_users` 的 bcrypt 哈希），默认用完即删；用 `-KeepDump` 保留后请自行妥善处理。
- 口令通过 `MYSQL_PWD` 传给客户端，不出现在命令行、进程列表和日志里。
- 源与目标指向同一台服务器／同一个库时脚本会直接拒绝执行，不会把自己同步给自己。
- `sync-db.local.env`、`sync-db.local.cmd`、`scripts/dump_*.sql` 都已在 `.gitignore` 中。

## 排错

| 现象 | 处理 |
| --- | --- |
| `mysql.exe / mysqldump.exe not found` | 在 `sync-db.local.env` 里设 `SYNC_MYSQL_BIN=<mysql>\bin`，或加 `-MysqlBinDir` |
| `source and target point at the SAME server` | 云端地址没解析出来，用 `-SourceHost <云端IP>` 明确指定 |
| `Table 'xxx' already exists` | `-NoDrop` 模式下才会出现；脚本已自动把 `CREATE TABLE` 改写成 `IF NOT EXISTS` |
| 某表 `DIFF` | 导入被中断。用 `-KeepDump` 留下快照，再 `-DumpFile` 重跑定位问题表 |
| 中文乱码 | 脚本固定 `--default-character-set=utf8mb4`；若本机 `my.ini` 不是 utf8mb4，两端字符集需对齐 |

## 备注：为什么同步脚本不写成纯 .cmd

`.cmd` 里解析 `.env`、逐表比对、错误定位都要靠 `for /f` 拼字符串，很难维护也难排错。
因此 `sync-db.cmd` 只做三件事：定位脚本、选 PowerShell（`pwsh` 优先，退回 `powershell`）、设置 UTF-8 控制台，
其余逻辑都在 `scripts/sync-db.ps1` 里 —— 与 `build.cmd` 只做转发、逻辑放 `scripts/deploy.js` 是同一套思路。

另外，`sync-db.cmd` 与 `sync-db.ps1` 都刻意只用 ASCII：cmd.exe 用**控制台代码页**（中文 Windows 是 GBK/936）解析文件，
而文件本身是 UTF-8，写中文会变成乱码甚至让解析器错位（`build.cmd` 顶部有同样的说明）。
