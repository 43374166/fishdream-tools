# 部署说明

## 目录约定

```
/opt/fishdream/                 # 应用目录（与服务运行账号同名，不要放在 /usr/local/go）
├── server                      # 二进制（make build-linux 产物）
├── .env                        # 非敏感配置（chmod 640，属主 fishdream:fishdream）
├── conf/
│   └── license_private_key.pem # 激活码私钥（chmod 600，只读挂载给服务）
├── uploads/                    # 上传文件（本地存储模式）
├── tmp/                        # 分片临时目录（必须在静态目录之外）
└── logs/                       # 可选：LOG_FILE 指向这里

/etc/fishdream/fishdream.env    # 敏感配置（chmod 600，属主 root:fishdream）
```

## 一次性准备

```bash
# 1) 专用账号与目录
useradd --system --home /opt/fishdream --shell /usr/sbin/nologin fishdream
install -d -o fishdream -g fishdream /opt/fishdream/{uploads,tmp,logs}
install -d -o root -g fishdream -m 750 /etc/fishdream

# 2) 敏感配置（不要把密钥写进 /opt/fishdream/.env）
cat >/etc/fishdream/fishdream.env <<'EOF'
JWT_SECRET=<openssl rand -base64 48>
DB_PASSWORD=<数据库口令>
OBS_ACCESS_KEY_ID=<轮换后的 AK>
OBS_SECRET_KEY=<轮换后的 SK>
WX_APP_SECRET=<重置后的 AppSecret>
EOF
chmod 600 /etc/fishdream/fishdream.env

# 3) 激活码私钥（只上传一次，绝不能进仓库）
scp conf/license_private_key.pem root@server:/opt/fishdream/conf/
chmod 600 /opt/fishdream/conf/license_private_key.pem
chown fishdream:fishdream /opt/fishdream/conf/license_private_key.pem
```

## 构建与发布

```bash
# 本地（Windows 用 build_linux2.0.cmd，或 Git Bash/WSL 下执行）
make build-linux            # 产出 bin/server-linux-amd64

# 上传：先传成 .new 再 mv（正在运行的二进制无法被直接覆盖）
scp bin/server-linux-amd64 root@server:/opt/fishdream/server.new
ssh root@server 'mv -f /opt/fishdream/server.new /opt/fishdream/server \
  && chmod +x /opt/fishdream/server \
  && chown fishdream:fishdream /opt/fishdream/server \
  && systemctl restart fishdream \
  && sleep 2 && systemctl is-active fishdream'

# 验证
ssh root@server 'curl -sf http://127.0.0.1:8899/readyz && echo OK'
```

### 产物压缩（重要）

构建固定带 `-trimpath -tags nomsgpack -ldflags "-s -w"`，实测 **32.39 MB → 16.45 MB**：

| 参数 | 作用 | 收益 |
| --- | --- | --- |
| `-ldflags "-s -w"` | 去掉符号表与 DWARF 调试信息 | −9.8 MB |
| `-tags nomsgpack` | 不编译 gin 的 msgpack 绑定（项目只用 JSON） | −6.1 MB |
| `-trimpath` | 不写入本机绝对路径，产物可复现 | 几乎不省体积，但不泄漏 `C:\Users\...` |

两条注意：

- **不要加 `-buildvcs=false`**：它会写回含仓库绝对路径的版本信息，正好抵消 `-trimpath`。
- `-s -w` 之后 panic 栈只有函数名、没有文件名行号。需要排查线上崩溃时，单独构建一个不裁剪的版本即可。

`build_linux2.0.cmd` 另外把上传从 `scp` 换成了**本机 gzip + ssh stdin + 服务端 tar 解包**：
16.45 MB 压到 **6.41 MB（−61%）**，1 Mbps 上行下 2.5 分钟降到约 1 分钟。手工上传同样建议先压缩：

```bash
gzip -9 -c bin/server-linux-amd64 | ssh root@server \
  'gunzip -c > /opt/fishdream/server.new && chmod +x /opt/fishdream/server.new'
```

还想再小，可选用 [UPX](https://upx.github.io/)（`winget install upx`）在构建后压一次，通常能到 4~5 MB
（`upx --best --lzma fishdream-api`）。代价：启动时需自解压、内存占用上升、杀软可能误报，小内存 VPS 请先压测。

## 安装 systemd 单元

```bash
install -m 644 deploy/fishdream.service /etc/systemd/system/fishdream.service
systemctl daemon-reload
systemctl enable --now fishdream
journalctl -u fishdream -f          # 查看结构化日志
```

## 反向代理要点（Nginx）

- 业务接口统一挂在 `/v1` 之下（`internal/routes.APIPrefix`）。Nginx 侧把
  `/prod-api/**` 归一化到 `/v1/**`（见 `md2card/nginx.conf`），
  `api.fishdream.xyz` 则同时反代 `/v1/**`（本服务 8899）与 `/mini/**`（社区团购 9527）
- 后端必须配置 `TRUSTED_PROXIES=<Nginx 内网 IP>`，否则限流会把所有请求算到代理这一个 IP 上
- 生产必须显式配置 `CORS_ALLOW_ORIGINS`（留空会启动失败）
- 静态文件（`/uploads/`）建议由 Nginx 直接服务，并确认只暴露上传目录中允许公开的部分
- WebSocket（`/v1/ws/performance`）需要 `Upgrade`/`Connection` 头透传与较长的读超时

## 上线检查清单

- [ ] `git log` 中不再包含 `.env` 与含真实账号的 `sql/Dump*.sql`（如需清理历史用 `git filter-repo`）
- [ ] 所有曾入库的凭据已轮换（数据库 / OBS / 微信 / JWT）
- [ ] `/readyz` 返回 200，`/metrics` 可被监控抓取
- [ ] `APP_ENV=production`、`DB_AUTO_MIGRATE=false`
- [ ] `SUPER_ADMIN_USERNAMES` 指向真实管理员账号，且该账号能登录后台
- [ ] 备份策略覆盖数据库与 `uploads/`（或确认已全部入 OBS）
