"""
================================================================================
 md2card 部署工具  (deploy_tool.py)
================================================================================

 tkinter 写的可视化部署面板，外观参照 Semi Design 的设计语言：
 主色 #3370ff、10px 圆角、12/13px 字号、克制的中性灰阶、自定义下划线 Tab。

     python scripts/deploy_tool.py        （或双击 scripts/run.bat）
     右上角「? 使用说明」有内置帮助弹框。

--------------------------------------------------------------------------------
 【构建 + 上传】
   · 构建        —— 执行 package.json 的 build 脚本
   · 上传 OBS    —— obsutil sync dist/ -> obs://<桶>/<前缀>/（自动带一年强缓存）
   · 上传服务器  —— 只把 dist/index.html 传上去（1M 带宽下唯一该走服务器的文件）
   · 一键部署    —— 上面三步串起来
   · SSH 命令    —— 连接远程服务器、执行任意命令
   · 文件传输    —— 本地/远程双栏，上传 / 下载

 【SSL 证书】
   · 本地生成    —— 用 Python cryptography 生成自签证书（.crt + .key），
                    证书名自己命名；支持多域名（SAN）、自定义有效期
   · Let's Encrypt —— 通过 certbot 签发免费受信任证书
                    webroot（推荐）/ standalone / DNS-01（可签通配符）

--------------------------------------------------------------------------------
 依赖
   Python 3.8+（自带 tkinter）
   cryptography（本地生成证书需要；纯 Python，不用装 openssl）
       python -m pip install cryptography
   paramiko（强烈建议）：不装则无 SSH 终端与文件浏览，上传退化为系统 scp
       python -m pip install paramiko
   obsutil.exe：放 tools/obsutil/ 即可，工具会自动找到
"""

from __future__ import annotations

import base64
import json
import os
import queue
import re
import shlex
import shutil
import subprocess
import sys
import threading
import traceback
import webbrowser
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Optional

import tkinter as tk
from tkinter import filedialog, messagebox, ttk

# ==============================================================================
#  0. 设计令牌（取值对齐 Semi Design）
# ==============================================================================

APP_TITLE = "md2card 部署工具"

# 默认部署目标：家庭宽带服务器（旧云服务器 1.94.246.32 已不再使用）。
DEFAULT_SERVER_HOST = "192.168.1.36"
LEGACY_SERVER_HOST = "1.94.246.32"

# obsutil 下载入口（官方文档页；zip 直链在弹窗里一并给出）
OBSUTIL_DOC_URL = "https://support.huaweicloud.com/utiltg-obs/obs_11_0004.html"
OBSUTIL_ZIP_URL = ("https://obs-community.obs.cn-north-1.myhuaweicloud.com/"
                   "obsutil/current/obsutil_windows_amd64.zip")

C_PRIMARY = "#3370ff"
C_PRIMARY_HOVER = "#2b62e0"
C_PRIMARY_ACTIVE = "#1f4dc4"
C_PRIMARY_LIGHT = "#eef3ff"
C_PRIMARY_LIGHT_HOVER = "#e0e9ff"

C_SUCCESS = "#00b42a"
C_SUCCESS_HOVER = "#009a25"
C_WARNING = "#ff7d00"
C_DANGER = "#f53f3f"
C_DANGER_HOVER = "#dc3232"

C_TEXT_0 = "#1c1f23"
C_TEXT_1 = "#333639"
C_TEXT_2 = "#646a73"
C_TEXT_3 = "#9aa0a8"

C_BG_0 = "#ffffff"
C_BG_1 = "#f7f8fa"
C_FILL_0 = "#f2f3f5"
C_FILL_1 = "#e9ebef"
C_BORDER = "#e3e5e9"
C_BORDER_STRONG = "#d5d8dd"

# 按钮圆角：用户要求"大一点"，给到 10（接近 Semi 的大圆角）
BTN_RADIUS = 10
CARD_RADIUS = 10
BTN_H = 32
BTN_H_SM = 28

FONT_FAMILY_FALLBACK = ["Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", "Arial"]
FONT_MONO = "Consolas"

PAD = 10
SP_SM = 5
SP_MD = 10
SP_LG = 14

# 卡片内边距 / 标题下间距。整个左列有 3 张卡片，纵向空间很紧张，
# 这几像素会直接决定"最后一行按钮会不会被裁掉"。
CARD_PAD = 10
TITLE_GAP = 6

CONFIG_FILE = Path(__file__).resolve().parent / ".deploy_tool.json"


# ==============================================================================
#  1. 配置读取
# ==============================================================================

@dataclass
class DeployConfig:
    cdn_base: str = ""
    asset_prefix: str = "md2card"
    obs_bucket: str = ""
    obs_endpoint: str = "obs.cn-north-4.myhuaweicloud.com"
    server_host: str = DEFAULT_SERVER_HOST
    server_user: str = "root"
    server_port: int = 22
    server_html_root: str = "/usr/share/nginx/html"
    api_prefix: str = "/prod-api"
    source: str = "default"

    @property
    def obs_remote(self) -> str:
        return f"obs://{self.obs_bucket}/{self.asset_prefix}/"


def _normalize_host(cfg: DeployConfig) -> DeployConfig:
    """把「空主机 / 旧云服务器」统一收敛到当前默认服务器。

    deploy-meta.json、deployConfig.ts、历史 .deploy_tool.json 里都可能残留
    1.94.246.32，用户已经换到 192.168.1.36 了，这里兜底一次，避免上传到旧机器。
    """
    host = (cfg.server_host or "").strip()
    if not host or host == LEGACY_SERVER_HOST:
        cfg.server_host = DEFAULT_SERVER_HOST
    return cfg


def load_config(project_root: Path) -> DeployConfig:
    cfg = DeployConfig()

    meta_path = project_root / "dist" / "deploy-meta.json"
    if meta_path.exists():
        try:
            d = json.loads(meta_path.read_text(encoding="utf-8"))
            cfg.cdn_base = d.get("cdnBase", "")
            cfg.asset_prefix = d.get("assetPrefix", cfg.asset_prefix)
            cfg.obs_bucket = d.get("obsBucket", "")
            cfg.obs_endpoint = d.get("obsEndpoint", cfg.obs_endpoint)
            cfg.server_host = d.get("serverHost", "")
            cfg.server_user = d.get("serverUser", cfg.server_user)
            cfg.server_port = int(d.get("serverPort", cfg.server_port))
            cfg.server_html_root = d.get("serverHtmlRoot", cfg.server_html_root)
            cfg.api_prefix = d.get("apiPrefix", cfg.api_prefix)
            cfg.source = "dist/deploy-meta.json"
            return _normalize_host(cfg)
        except Exception:
            pass

    ts_path = project_root / "src" / "common" / "deployConfig.ts"
    if ts_path.exists():
        try:
            text = ts_path.read_text(encoding="utf-8")

            def g(k, d=""):
                m = re.search(rf"export const {k}\s*=\s*'([^']*)'", text)
                return m.group(1) if m else d

            def gi(k, d):
                m = re.search(rf"export const {k}\s*=\s*(\d+)", text)
                return int(m.group(1)) if m else d

            bucket_url = g("OBS_BUCKET_URL")
            cfg.obs_bucket = g("OBS_BUCKET")
            cfg.asset_prefix = g("OBS_ASSET_PREFIX", cfg.asset_prefix)
            cfg.server_host = g("SERVER_HOST")
            cfg.server_user = g("SERVER_USER", cfg.server_user)
            cfg.server_port = gi("SERVER_PORT", cfg.server_port)
            cfg.server_html_root = g("SERVER_HTML_ROOT", cfg.server_html_root)
            cfg.api_prefix = g("API_PREFIX", cfg.api_prefix)
            m = re.search(r"https?://[^.]+\.(.+)$", bucket_url)
            if m:
                cfg.obs_endpoint = m.group(1)
            cfg.cdn_base = f"{bucket_url}/{cfg.asset_prefix}/"
            cfg.source = "src/common/deployConfig.ts"
        except Exception:
            pass

    return _normalize_host(cfg)


def _download_dirs() -> list[Path]:
    """返回本机可能的「下载」目录。

    中文 Windows / 改过保存位置的机器上，下载目录经常不在
    %USERPROFILE%\\Downloads（例如 D:\\Downloads），这里一并覆盖：
      1. 用户目录下的 Downloads / 下载
      2. 注册表里的「下载」已知文件夹（改过位置的以它为准）
      3. C~G 盘的 Downloads / 下载（存在才用）
    """
    candidates: list[Path] = []
    home = Path.home()
    candidates += [home / "Downloads", home / "下载"]

    if os.name == "nt":
        try:
            import winreg
            with winreg.OpenKey(
                    winreg.HKEY_CURRENT_USER,
                    r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as key:
                raw, _ = winreg.QueryValueEx(
                    key, "{374DE290-123F-4565-9164-39C4925E467B}")
                candidates.append(Path(os.path.expandvars(raw)))
        except Exception:
            pass
        for letter in "CDEFG":
            candidates += [Path(f"{letter}:\\Downloads"), Path(f"{letter}:\\下载")]

    out: list[Path] = []
    seen: set[str] = set()
    for d in candidates:
        try:
            if not d.is_dir():
                continue
            key = str(d.resolve())
        except OSError:
            continue
        if key not in seen:
            seen.add(key)
            out.append(d)
    return out


def find_obsutil(project_root: Path) -> Optional[str]:
    names = ["obsutil.exe", "obsutil"] if os.name == "nt" else ["obsutil"]
    for n in names:
        c = project_root / "tools" / "obsutil" / n
        if c.exists():
            return str(c)
    found = shutil.which("obsutil")
    if found:
        return found
    home = Path.home()
    for n in names:
        for c in (home / "obsutil" / n, home / "Downloads" / "obsutil" / n):
            if c.exists():
                return str(c)
    # 下载目录可能被改到 D 盘等位置，逐个已知「下载」目录找
    for download_dir in _download_dirs():
        try:
            for n in names:
                direct = download_dir / n
                if direct.exists():
                    return str(direct)
            for e in download_dir.iterdir():
                if not e.is_dir() or not e.name.lower().startswith("obsutil"):
                    continue
                for n in names:
                    c = e / n
                    if c.exists():
                        return str(c)
                for sub in e.iterdir():
                    if sub.is_dir():
                        for n in names:
                            c = sub / n
                            if c.exists():
                                return str(c)
        except Exception:
            continue
    return None


# 远程环境探测脚本：输出 KEY=base64(value)，路径里带空格/中文也不会串行。
# 探测内容：系统、nginx 二进制/版本/配置/前缀/服务状态、站点根目录、
#           SSL 证书与私钥、证书目录内容、server_name、证书 subject/有效期/SAN。
ENV_PROBE_SCRIPT = r'''
b64() { printf '%s' "$1" | base64 | tr -d '\n'; }
emit() { printf '%s=%s\n' "$1" "$(b64 "$2")"; }

OS_NAME="$(. /etc/os-release 2>/dev/null; printf '%s %s' "$NAME" "$VERSION_ID")"
NGX_BIN="$(command -v nginx 2>/dev/null)"
NGX_VER="$(nginx -v 2>&1 | head -1)"
NGX_TEST="$(nginx -t 2>&1)"
NGX_TREE="$(nginx -T 2>/dev/null)"
NGX_CONF="$(printf '%s' "$NGX_TEST" | sed -n 's/.*configuration file \(.*\) syntax is ok.*/\1/p' | head -1)"
if [ -z "$NGX_CONF" ]; then
  NGX_CONF="$(printf '%s' "$NGX_TREE" | sed -n 's/^# configuration file \(.*nginx\.conf\):.*/\1/p' | head -1)"
fi
NGX_PREFIX="$(nginx -V 2>&1 | tr ' ' '\n' | sed -n 's/^--prefix=//p' | head -1)"
NGX_SERVICE="$(systemctl is-active nginx 2>/dev/null)"
ROOTS="$(printf '%s' "$NGX_TREE" | sed -n 's/^[[:space:]]*root[[:space:]]\+\([^;]*\);.*/\1/p' | sort -u | tr '\n' ' ')"
CERT_LIST="$(printf '%s' "$NGX_TREE" | sed -n 's/^[[:space:]]*ssl_certificate[[:space:]]\+\([^;]*\);.*/\1/p' | sort -u | tr '\n' ' ')"
KEY_LIST="$(printf '%s' "$NGX_TREE" | sed -n 's/^[[:space:]]*ssl_certificate_key[[:space:]]\+\([^;]*\);.*/\1/p' | sort -u | tr '\n' ' ')"
NAMES="$(printf '%s' "$NGX_TREE" | sed -n 's/^[[:space:]]*server_name[[:space:]]\+\([^;]*\);.*/\1/p' | tr '\n' ' ')"
# server_name 会在多个 server 块里重复，去重后再展示/回填
NAMES="$(printf '%s\n' $NAMES | awk 'NF && !seen[$0]++' | tr '\n' ' ')"

# 主域名：取「只有两段」的裸域名（如 fishdream.xyz），排除 api./home. 子域
PRIMARY_DOMAIN="$(printf '%s\n' $NAMES | awk -F. 'NF==2 && $0 !~ /^_/ && $0 != "localhost" {print; exit}')"

# 主站根目录：在 nginx -T 里找 server_name 恰好包含主域名的 server 块，取它自己的 root。
# 这样 fishdream.xyz 不会误拿到 home.fishdream.xyz 的 /usr/share/nginx/home_html。
ROOT_PRIMARY=""
if [ -n "$PRIMARY_DOMAIN" ]; then
  ROOT_PRIMARY="$(printf '%s\n' "$NGX_TREE" | awk -v dom="$PRIMARY_DOMAIN" '
    $0 ~ /^[[:space:]]*server_name[[:space:]]/ {
      line=$0
      sub(/^[[:space:]]*server_name[[:space:]]+/, "", line)
      sub(/;.*/, "", line)
      n=split(line, a, " ")
      hit=0
      for (i=1; i<=n; i++) if (a[i] == dom) hit=1
      if (hit) { grab=1; next }
    }
    grab && /^[[:space:]]*root[[:space:]]/ {
      line=$0
      sub(/;.*/, "", line)
      sub(/^[[:space:]]*root[[:space:]]+/, "", line)
      gsub(/^["\047]|["\047]$/, "", line)
      print line
      exit
    }
    grab && /^[[:space:]]*}/ { grab=0 }
  ')"
fi

# 站点根目录优先级：
#   1) 主域名 server 块里的 root（最准确）
#   2) index.html 里引用了 md2card 的 root
#   3) /usr/share/nginx/html（nginx 默认站点）
#   4) 目录名恰好是 html 且存在 index.html
#   5) 任意存在 index.html 的 root
#   6) 任意存在的 root
WEB_ROOT="$ROOT_PRIMARY"
if [ -z "$WEB_ROOT" ] || [ ! -d "$WEB_ROOT" ]; then
  WEB_ROOT=""
  for r in $ROOTS; do
    if [ -f "$r/index.html" ] && grep -qi "md2card" "$r/index.html" 2>/dev/null; then
      WEB_ROOT="$r"; break
    fi
  done
fi
if [ -z "$WEB_ROOT" ] && [ -f /usr/share/nginx/html/index.html ]; then
  WEB_ROOT=/usr/share/nginx/html
fi
if [ -z "$WEB_ROOT" ]; then
  for r in $ROOTS; do
    case "$r" in
      */html) [ -f "$r/index.html" ] && WEB_ROOT="$r" && break ;;
    esac
  done
fi
if [ -z "$WEB_ROOT" ]; then
  for r in $ROOTS; do [ -f "$r/index.html" ] && WEB_ROOT="$r" && break; done
fi
if [ -z "$WEB_ROOT" ]; then
  for r in $ROOTS; do [ -d "$r" ] && WEB_ROOT="$r" && break; done
fi
[ -z "$WEB_ROOT" ] && [ -d /usr/share/nginx/html ] && WEB_ROOT=/usr/share/nginx/html

CERT1="$(printf '%s' "$CERT_LIST" | awk '{print $1}')"
KEY1="$(printf '%s' "$KEY_LIST" | awk '{print $1}')"
SSL_DIR=""
[ -n "$CERT1" ] && SSL_DIR="$(dirname "$CERT1")"
[ -z "$SSL_DIR" ] && [ -d /etc/nginx/ssl ] && SSL_DIR=/etc/nginx/ssl
SSL_FILES=""
if [ -n "$SSL_DIR" ] && [ -d "$SSL_DIR" ]; then
  SSL_FILES="$(ls -1 "$SSL_DIR" 2>/dev/null | head -30 | tr '\n' ' ')"
fi
CERT_INFO=""
if [ -n "$CERT1" ] && [ -f "$CERT1" ]; then
  CERT_INFO="$(openssl x509 -in "$CERT1" -noout -subject -dates -ext subjectAltName 2>/dev/null | tr '\n' '|')"
fi

emit OS_NAME "$OS_NAME"
emit NGX_BIN "$NGX_BIN"
emit NGX_VER "$NGX_VER"
emit NGX_CONF "$NGX_CONF"
emit NGX_PREFIX "$NGX_PREFIX"
emit NGX_SERVICE "$NGX_SERVICE"
emit WEB_ROOT "$WEB_ROOT"
emit WEB_ROOT_ALL "$ROOTS"
emit PRIMARY_DOMAIN "$PRIMARY_DOMAIN"
emit CERT_LIST "$CERT_LIST"
emit KEY_LIST "$KEY_LIST"
emit SSL_DIR "$SSL_DIR"
emit SSL_FILES "$SSL_FILES"
emit SERVER_NAMES "$NAMES"
emit CERT_INFO "$CERT_INFO"
'''


# ==============================================================================
#  2. 子进程
# ==============================================================================
class CmdError(RuntimeError):
    def __init__(self, cmd: str, code: int, tail: str = ""):
        super().__init__(f"命令失败（退出码 {code}）: {cmd}" + (f"\n{tail}" if tail else ""))
        self.code = code
        self.tail = tail


class TaskError(RuntimeError):
    """可预期的任务失败（连接失败、缺少依赖等）。

    与 CmdError 的区别：这类错误已经是一条人能看懂的说明，_task 只打印
    这一行，不再追加整段 traceback —— 否则连不上服务器时日志会被刷屏。
    """


def _nw() -> dict:
    if os.name == "nt":
        return {"creationflags": getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)}
    return {}


def run_stream(
    args: list[str],
    cwd: Optional[Path],
    on_line: Callable[[str], None],
    cancel: threading.Event,
    env: Optional[dict] = None,
) -> int:
    on_line(f"$ {' '.join(args)}")
    full_env = {**os.environ, **(env or {})}
    full_env.setdefault("PYTHONIOENCODING", "utf-8")

    proc = subprocess.Popen(
        args, cwd=str(cwd) if cwd else None,
        stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
        text=True, encoding="utf-8", errors="replace", bufsize=1,
        env=full_env, **_nw(),
    )
    tail: list[str] = []
    assert proc.stdout is not None
    for line in proc.stdout:
        if cancel.is_set():
            proc.kill()
            break
        line = line.rstrip("\r\n")
        tail.append(line)
        if len(tail) > 40:
            tail.pop(0)
        on_line(line)
    try:
        proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        proc.kill()

    code = proc.returncode or 0
    if code != 0 and not cancel.is_set():
        raise CmdError(" ".join(args), code, "\n".join(tail[-8:]))
    return code


# ==============================================================================
#  3. 后端
# ==============================================================================

class Backend:
    def __init__(self, project_root: Path, cfg: DeployConfig):
        self.root = project_root
        self.cfg = cfg
        self.obsutil = find_obsutil(project_root)
        self.host = cfg.server_host
        self.user = cfg.server_user
        self.port = cfg.server_port
        self.password = ""
        self.key_file = ""
        self._ssh = None
        self._sftp = None

    # ---- 构建 ----
    def build_command(self) -> list[str]:
        pkg = json.loads((self.root / "package.json").read_text(encoding="utf-8"))
        script = pkg.get("scripts", {}).get("build")
        if not script:
            raise RuntimeError("package.json 里没有 build 脚本")
        toks = script.split()
        out = [toks[0]]
        for t in toks[1:]:
            out.append(str((self.root / t[2:]).resolve()) if t.startswith(("./", "../")) else t)
        return [shutil.which(out[0]) or out[0], *out[1:]]

    def has_dist(self) -> bool:
        return (self.root / "dist" / "index.html").exists()

    # ---- OBS ----
    def obs_sync_command(self) -> list[str]:
        return [
            self.obsutil or "obsutil", "sync", str(self.root / "dist"), self.cfg.obs_remote,
            "-exclude=index.html", "-exclude=deploy-meta.json", "-exclude=*.tar.gz",
            "-meta=Cache-Control:public, max-age=31536000, immutable", "-j=8", "-p=4",
        ]

    # ---- SSH ----
    @property
    def has_paramiko(self) -> bool:
        try:
            import paramiko  # noqa: F401
            return True
        except Exception:
            return False

    def ssh_available(self) -> bool:
        return shutil.which("ssh") is not None

    def scp_available(self) -> bool:
        return shutil.which("scp") is not None

    def connect(self, on_line: Callable[[str], None]) -> None:
        if not self.has_paramiko:
            raise RuntimeError("未安装 paramiko。请执行：python -m pip install paramiko")
        import paramiko

        on_line(f"连接 {self.user}@{self.host}:{self.port} ...")
        cli = paramiko.SSHClient()
        cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        kw: dict = {
            "hostname": self.host, "port": self.port, "username": self.user,
            "timeout": 15, "banner_timeout": 20, "auth_timeout": 20,
            "look_for_keys": not bool(self.password), "allow_agent": not bool(self.password),
        }
        if self.password:
            kw["password"] = self.password
        if self.key_file:
            kw.update(key_filename=self.key_file, look_for_keys=False, allow_agent=False)
        cli.connect(**kw)
        self._ssh = cli
        self._sftp = cli.open_sftp()
        on_line(f"✔ 已连接 {self.user}@{self.host}")

    def disconnect(self) -> None:
        for o in (self._sftp, self._ssh):
            try:
                if o:
                    o.close()
            except Exception:
                pass
        self._sftp = self._ssh = None

    @property
    def connected(self) -> bool:
        return self._ssh is not None

    def exec(self, command: str, timeout: int = 120) -> tuple[int, str]:
        if not self.connected:
            raise RuntimeError("尚未连接服务器")
        _in, out, err = self._ssh.exec_command(command, timeout=timeout, get_pty=False)
        o = out.read().decode("utf-8", "replace")
        e = err.read().decode("utf-8", "replace")
        return out.channel.recv_exit_status(), o + e

    def exec_stream(self, command: str, on_line, cancel, timeout: int = 1800) -> int:
        if not self.connected:
            raise RuntimeError("尚未连接服务器")
        on_line(f"root@server$ {command}")
        _in, out, _err = self._ssh.exec_command(command, timeout=timeout, get_pty=True)
        ch = out.channel
        pending = ""
        while True:
            if cancel.is_set():
                ch.close()
                on_line("（已取消）")
                return 130
            if ch.recv_ready():
                pending += ch.recv(65536).decode("utf-8", "replace").replace("\r\n", "\n").replace("\r", "\n")
                while "\n" in pending:
                    ln, pending = pending.split("\n", 1)
                    on_line(ln)
            elif ch.exit_status_ready() and not ch.recv_ready():
                break
            else:
                threading.Event().wait(0.05)
        if pending.strip():
            on_line(pending)
        return ch.recv_exit_status()

    # ---- SFTP ----
    def list_remote(self, path: str) -> list[tuple[str, bool, int]]:
        if not self.connected:
            raise RuntimeError("尚未连接服务器")
        out = []
        for a in self._sftp.listdir_attr(path):
            if a.filename in (".", ".."):
                continue
            is_dir = (a.st_mode or 0) & 0o170000 == 0o040000
            out.append((a.filename, is_dir, a.st_size or 0))
        out.sort(key=lambda e: (not e[1], e[0].lower()))
        return out

    def upload_file(self, local: Path, remote: str, on_line) -> None:
        if not self.connected:
            raise RuntimeError("尚未连接服务器")
        on_line(f"上传 {local.name} → {remote}")
        self._sftp.put(str(local), remote)

    def download_file(self, remote: str, local: Path, on_line) -> None:
        if not self.connected:
            raise RuntimeError("尚未连接服务器")
        on_line(f"下载 {remote} → {local}")
        self._sftp.get(remote, str(local))

    def sftp_exists(self, remote: str) -> bool:
        try:
            self._sftp.stat(remote)
            return True
        except Exception:
            return False

    # ---- 环境探测 ----
    def detect_environment(self) -> dict:
        """连上服务器后探测 nginx 部署位置、站点根目录、SSL 证书等。

        返回 dict（键名见 ENV_PROBE_SCRIPT）。所有值都已 base64 解码成文本，
        取不到时为空串，调用方按「空 = 未检测到」处理。
        """
        if not self.connected:
            raise RuntimeError("尚未连接服务器")
        code, out = self.exec(ENV_PROBE_SCRIPT, timeout=45)
        env: dict = {"_exit": str(code)}
        for line in out.splitlines():
            key, sep, value = line.partition("=")
            if not sep or not key or not key.replace("_", "").isalnum() or not key.isupper():
                continue
            try:
                env[key] = base64.b64decode(value).decode("utf-8", "replace").strip()
            except Exception:
                env[key] = ""
        return env


# ==============================================================================
#  4. UI 组件（Semi 风格）
# ==============================================================================

class Theme:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.font = self._pick_font(root)
        self.f_sm = (self.font, 11)
        self.f_base = (self.font, 12)
        self.f_bold = (self.font, 12, "bold")
        self.f_lg = (self.font, 14, "bold")
        self.f_title = (self.font, 16, "bold")
        self.f_mono = (FONT_MONO, 10)
        self._style()

    @staticmethod
    def _pick_font(root) -> str:
        try:
            import tkinter.font as tkfont
            avail = set(tkfont.families(root))
            for n in FONT_FAMILY_FALLBACK:
                if n in avail:
                    return n
        except Exception:
            pass
        return "TkDefaultFont"

    def _style(self) -> None:
        st = ttk.Style(self.root)
        try:
            st.theme_use("clam")
        except tk.TclError:
            pass
        st.configure(".", background=C_BG_0, foreground=C_TEXT_0, font=self.f_base)

        st.configure("Page.TFrame", background=C_BG_0)
        st.configure("Card.TFrame", background=C_BG_0)

        st.configure(
            "Semi.TEntry",
            fieldbackground=C_BG_0, background=C_BG_0, foreground=C_TEXT_0,
            bordercolor=C_BORDER_STRONG, lightcolor=C_BORDER_STRONG, darkcolor=C_BORDER_STRONG,
            insertcolor=C_PRIMARY, borderwidth=1, relief="solid", padding=(9, 5),
        )
        st.map("Semi.TEntry",
               bordercolor=[("focus", C_PRIMARY)],
               lightcolor=[("focus", C_PRIMARY)],
               darkcolor=[("focus", C_PRIMARY)])

        st.configure(
            "Semi.TCombobox",
            fieldbackground=C_BG_0, background=C_BG_0, foreground=C_TEXT_0,
            bordercolor=C_BORDER_STRONG, lightcolor=C_BORDER_STRONG, darkcolor=C_BORDER_STRONG,
            arrowcolor=C_TEXT_2, borderwidth=1, padding=(9, 5),
        )
        self.root.option_add("*TCombobox*Listbox.font", self.f_base)
        self.root.option_add("*TCombobox*Listbox.background", C_BG_0)
        self.root.option_add("*TCombobox*Listbox.selectBackground", C_PRIMARY_LIGHT)
        self.root.option_add("*TCombobox*Listbox.selectForeground", C_PRIMARY)

        # 文件树
        st.configure("Semi.Treeview", background=C_BG_0, fieldbackground=C_BG_0,
                     foreground=C_TEXT_0, rowheight=26, borderwidth=0, font=self.f_base)
        st.map("Semi.Treeview", background=[("selected", C_PRIMARY_LIGHT)],
               foreground=[("selected", C_PRIMARY)])
        st.configure("Semi.Treeview.Heading", background=C_BG_1, foreground=C_TEXT_2,
                     font=self.f_sm, relief="flat", borderwidth=0, padding=(8, 6))
        st.map("Semi.Treeview.Heading", background=[("active", C_FILL_0)])

        st.configure("Semi.Horizontal.TProgressbar", background=C_PRIMARY, troughcolor=C_FILL_0,
                     bordercolor=C_FILL_0, lightcolor=C_PRIMARY, darkcolor=C_PRIMARY,
                     borderwidth=0, thickness=2)


class _CanvasBtn(tk.Canvas):
    """圆角按钮的画布。单独抽出来，方便加进任意容器。

    用 Canvas 而不是 ttk.Button 的原因：ttk 在 Windows 上几乎没法同时控制
    圆角、hover、active 三态；Canvas 画平滑多边形反而干净可控。
    """

    def __init__(self, master, width, height, bg, radius):
        super().__init__(master, width=width, height=height,
                         highlightthickness=0, bd=0, bg=bg)
        self._radius = radius

    def rrect(self, x1, y1, x2, y2, r, **kw):
        """平滑多边形模拟圆角矩形。

        注意 smooth=True 会让边向内收，半径越大收得越多，
        所以这里把控制点外扩一点（r*0.10）来补偿，圆角才不会被"啃掉"。
        """
        e = r * 0.10
        pts = [
            x1 + r, y1, x2 - r, y1, x2 + e, y1, x2, y1 + r,
            x2, y2 - r, x2 + e, y2, x2 - r, y2, x1 + r, y2,
            x1 - e, y2, x1, y2 - r, x1, y1 + r, x1 - e, y1,
        ]
        return self.create_polygon(pts, smooth=True, **kw)


class SemiButton(tk.Frame):
    """Semi 风格按钮。variant: primary / secondary / ghost / danger / success"""

    V = {
        "primary":   dict(bg=C_PRIMARY,       fg="#ffffff", hov=C_PRIMARY_HOVER,       act=C_PRIMARY_ACTIVE),
        "secondary": dict(bg=C_BG_0,          fg=C_TEXT_1,  hov=C_FILL_0,              act=C_FILL_1),
        "ghost":     dict(bg=C_PRIMARY_LIGHT, fg=C_PRIMARY, hov=C_PRIMARY_LIGHT_HOVER, act=C_PRIMARY_LIGHT_HOVER),
        "danger":    dict(bg=C_DANGER,        fg="#ffffff", hov=C_DANGER_HOVER,        act="#bd2a2a"),
        "success":   dict(bg=C_SUCCESS,       fg="#ffffff", hov=C_SUCCESS_HOVER,       act="#008a21"),
    }
    BORDERED = {"secondary"}  # 需要描边的变体

    def __init__(self, master, text, command=None, variant="secondary",
                 theme=None, icon="", small=False, width=0, min_width=0):
        self.theme = theme
        self.variant = variant
        self.vc = self.V.get(variant, self.V["secondary"])
        font = (theme.font, 11) if (theme and small) else ((theme.font, 12) if theme else ("TkDefaultFont", 11))
        self._font = font
        self.label = f"{icon} {text}".strip() if icon else text
        self.command = command
        self._on = True
        self._hov = False

        import tkinter.font as tkfont
        f = tkfont.Font(family=font[0], size=font[1],
                        weight=font[2] if len(font) > 2 else "normal")
        pad = 14 if small else 18
        h = BTN_H_SM if small else BTN_H
        w = width or max(min_width, f.measure(self.label) + pad * 2)

        mbg = C_BG_0
        try:
            mbg = master["bg"] if "bg" in master.keys() else C_BG_0
        except Exception:
            pass
        super().__init__(master, bg=mbg, highlightthickness=0, bd=0)
        self.cv = _CanvasBtn(self, w, h, mbg, BTN_RADIUS)
        self.cv.pack()
        self._draw()

        self.cv.bind("<Enter>", self._enter)
        self.cv.bind("<Leave>", self._leave)
        self.cv.bind("<Button-1>", self._press)
        self.cv.bind("<ButtonRelease-1>", self._release)

    def _draw(self):
        c = self.cv
        c.delete("all")
        w, h = int(c["width"]), int(c["height"])
        vc = self.vc

        if not self._on:
            bg, fg = C_FILL_0, C_TEXT_3
            border = C_BORDER
        else:
            bg = vc["act"] if self._hov else vc["bg"]
            fg = vc["fg"]
            border = C_BORDER_STRONG if self.variant in self.BORDERED else bg
            if self.variant in self.BORDERED and self._hov:
                border = C_BORDER_STRONG

        if self.variant in self.BORDERED:
            c.rrect(0.5, 0.5, w - 0.5, h - 0.5, BTN_RADIUS, fill=border, outline="")
            c.rrect(1.4, 1.4, w - 1.4, h - 1.4, BTN_RADIUS - 1, fill=bg, outline="")
        else:
            c.rrect(0.5, 0.5, w - 0.5, h - 0.5, BTN_RADIUS, fill=bg, outline="")

        c.create_text(w / 2, h / 2, text=self.label, fill=fg, font=self._font)

    def _enter(self, _e):
        if self._on:
            self._hov = True
            self._draw()
            self.cv.configure(cursor="hand2")

    def _leave(self, _e):
        self._hov = False
        self._draw()

    def _press(self, _e):
        if self._on:
            self._hov = True
            self._draw()

    def _release(self, _e):
        if not self._on:
            return
        self._hov = False
        self._draw()
        if self.command:
            self.command()

    def set_enabled(self, on: bool):
        self._on = on
        self._hov = False
        self._draw()
        self.cv.configure(cursor="hand2" if on else "")

    def set_text(self, text: str):
        self.label = text
        self._draw()


class SemiCheck(tk.Frame):
    def __init__(self, master, text, variable: tk.BooleanVar, theme=None):
        bg = C_BG_0
        try:
            bg = master["bg"] if "bg" in master.keys() else C_BG_0
        except Exception:
            pass
        super().__init__(master, bg=bg, highlightthickness=0, bd=0)
        self.var = variable
        self.cv = tk.Canvas(self, width=17, height=17, highlightthickness=0, bd=0, bg=bg)
        self.cv.pack(side="left")
        self.lb = tk.Label(self, text=text, bg=bg, fg=C_TEXT_1,
                           font=(theme.font, 11) if theme else ("TkDefaultFont", 10))
        self.lb.pack(side="left", padx=(6, 0))
        for w in (self.cv, self.lb):
            w.bind("<Button-1>", self._toggle)
            w.configure(cursor="hand2")
        self.var.trace_add("write", lambda *_: self._draw())
        self._draw()

    def _draw(self):
        c = self.cv
        c.delete("all")
        if self.var.get():
            c.create_oval(0, 0, 16, 16, fill=C_PRIMARY, outline=C_PRIMARY)
            c.create_line(4.5, 8.5, 7, 11, fill="#fff", width=2, capstyle="round")
            c.create_line(7, 11, 12, 5.5, fill="#fff", width=2, capstyle="round")
        else:
            c.create_oval(0.5, 0.5, 15.5, 15.5, fill=C_BG_0, outline=C_BORDER_STRONG)

    def _toggle(self, _e=None):
        self.var.set(not self.var.get())


class SemiRadioRow(tk.Frame):
    def __init__(self, master, options, variable: tk.StringVar, theme):
        bg = C_BG_0
        try:
            bg = master["bg"] if "bg" in master.keys() else C_BG_0
        except Exception:
            pass
        super().__init__(master, bg=bg, highlightthickness=0, bd=0)
        self.var = variable
        self.map: dict[str, tk.Canvas] = {}
        for val, label in options:
            row = tk.Frame(self, bg=bg)
            row.pack(anchor="w", pady=1, fill="x")
            c = tk.Canvas(row, width=17, height=17, highlightthickness=0, bd=0, bg=bg)
            c.pack(side="left")
            lb = tk.Label(row, text=label, bg=bg, fg=C_TEXT_1, font=(theme.font, 11), justify="left")
            lb.pack(side="left", padx=(6, 0))
            self.map[val] = c
            for w in (c, lb):
                w.bind("<Button-1>", lambda e, v=val: self.var.set(v))
                w.configure(cursor="hand2")
        self.var.trace_add("write", lambda *_: self._draw())
        self._draw()

    def _draw(self):
        cur = self.var.get()
        for val, c in self.map.items():
            c.delete("all")
            sel = val == cur
            c.create_oval(1, 1, 15, 15, fill=C_BG_0,
                          outline=C_PRIMARY if sel else C_BORDER_STRONG,
                          width=2 if sel else 1.4)
            if sel:
                c.create_oval(5, 5, 11, 11, fill=C_PRIMARY, outline=C_PRIMARY)


class Card(tk.Frame):
    """Semi 卡片：圆角描边 + 标题 + 内容区。

    tk.Frame 画不出圆角，所以叠两层：

        Card (普通 Frame，高度由真实子控件撑开 ← 这是关键)
          ├── _bgc  Canvas   place(x=0,y=0,relwidth=1,relheight=1) 只负责画圆角底
          └── body  Frame    pack(fill=both, expand=True) 放真实控件

    ⚠️ 为什么不能用 place 摆 body：
       place 摆放的子控件不会把尺寸上报给父容器，Card 用 pack(fill="x")
       时会算出高度 0，内容全被裁掉；而 body 若用 relheight=1，
       它的请求高度又等于 Card 当前高度 —— 自引用会永久锁死在 1px。
       让 body 走 pack、只有背景走 place，两边都各得其所。
    """

    def __init__(self, master, title="", theme=None, padding=CARD_PAD):
        try:
            mbg = master["bg"] if "bg" in master.keys() else C_BG_0
        except Exception:
            mbg = C_BG_0
        super().__init__(master, bg=mbg, highlightthickness=0, bd=0)

        self._bgc = tk.Canvas(self, bg=mbg, highlightthickness=0, bd=0)
        self._bgc.place(x=0, y=0, relwidth=1, relheight=1)
        self._bgc.bind("<Configure>", lambda e: self._paint(e.width, e.height))

        # body 只能 fill="x"：用 fill="both"+expand 的话，卡片会去抢父容器
        # 的全部高度，内容就被挤在一小块里（看起来像被裁掉）。
        self.body = tk.Frame(self, bg=C_BG_0)
        self.body.pack(fill="x", padx=padding, pady=padding)

        if title:
            head = tk.Frame(self.body, bg=C_BG_0)
            head.pack(fill="x")
            tk.Label(head, text=title, bg=C_BG_0, fg=C_TEXT_0,
                     font=(theme.font, 12, "bold") if theme else ("TkDefaultFont", 11, "bold")
                     ).pack(side="left", pady=(0, TITLE_GAP))

    def _paint(self, w, h):
        c = self._bgc
        c.delete("cardbg")
        if w < 6 or h < 6:
            return
        _rr(c, 0.5, 0.5, w - 0.5, h - 0.5, CARD_RADIUS,
            fill=C_BG_0, outline=C_BORDER, tags="cardbg")
        c.tag_lower("cardbg")

    @property
    def bg(self):
        return C_BG_0


def _rr(canvas: tk.Canvas, x1, y1, x2, y2, r, **kw):
    """在画布上画一个圆角矩形（平滑多边形近似）"""
    e = r * 0.10
    pts = [
        x1 + r, y1, x2 - r, y1, x2 + e, y1, x2, y1 + r,
        x2, y2 - r, x2 + e, y2, x2 - r, y2, x1 + r, y2,
        x1 - e, y2, x1, y2 - r, x1, y1 + r, x1 - e, y1,
    ]
    return canvas.create_polygon(pts, smooth=True, **kw)


def make_scroll_column(parent) -> tuple[tk.Frame, tk.Frame]:
    """生成一个可纵向滚动的列，返回 (外层容器, 放内容的 Frame)。

    由调用方决定外层容器怎么 pack（左右分栏要 side="left"）；

    为什么需要：左列三张卡片加起来约 500px，窗口再矮一点就装不下，
    pack 会**压缩**卡片（不是滚动），最后一行按钮直接被裁掉。
    给它一个滚动容器，卡片就能始终保持自然高度，空间不够时用户滚一下即可。

    滚动条是自绘的极简竖条：平时隐形，鼠标进入本区域才显示 ——
    原生 ttk 滚动条又宽又灰，是用户明确说"很丑"的东西。
    """
    holder = tk.Frame(parent, bg=C_BG_0)
    canvas = tk.Canvas(holder, bg=C_BG_0, highlightthickness=0, bd=0)
    canvas.pack(fill="both", expand=True)

    inner = tk.Frame(canvas, bg=C_BG_0)
    win = canvas.create_window(0, 0, window=inner, anchor="nw")

    sb = tk.Canvas(holder, width=5, bg=C_BG_0, highlightthickness=0, bd=0)
    state = {"hover": False}

    def draw_sb(show: bool):
        state["hover"] = show
        sb.delete("all")
        h = canvas.winfo_height()
        if h < 20:
            return
        first, last = canvas.yview()
        if last - first >= 0.999:
            return
        _rr(sb, 0, first * h, 5, last * h, 2.5,
            fill="#b9bec6" if show else "#d8dbe0", outline="")

    def on_scroll(e):
        canvas.yview_scroll(-1 if e.delta > 0 else 1, "units")
        draw_sb(True)

    def sb_drag(e):
        canvas.yview_moveto(max(0.0, min(1.0, e.y / max(1, canvas.winfo_height()))))
        draw_sb(True)

    sb.bind("<Button-1>", sb_drag)
    sb.bind("<B1-Motion>", sb_drag)
    sb.bind("<Enter>", lambda e: draw_sb(True))
    sb.bind("<Leave>", lambda e: draw_sb(False))
    canvas.bind("<Enter>", lambda e: canvas.bind_all("<MouseWheel>", on_scroll))
    canvas.bind("<Leave>", lambda e: canvas.unbind_all("<MouseWheel>"))

    def relayout():
        w, h = canvas.winfo_width(), canvas.winfo_height()
        if w < 4:
            return
        canvas.itemconfigure(win, width=w)
        inner.update_idletasks()
        canvas.configure(scrollregion=(0, 0, w, max(inner.winfo_reqheight(), h)))
        sb.place(relx=1.0, x=-6, y=0, width=5, relheight=1, anchor="ne")
        draw_sb(state["hover"])

    canvas.bind("<Configure>", lambda e: (canvas.after_idle(relayout), draw_sb(state["hover"])))
    inner.bind("<Configure>", lambda e: canvas.after_idle(relayout))

    inner._scroll_canvas = canvas  # type: ignore[attr-defined]
    return holder, inner


class TabBar(tk.Frame):
    """自定义 Tab 切换条：选中项主色 + 底部 2px 下划线（Semi 的样式）。

    不用 ttk.Notebook 的原因：它的标签在 Windows 上是凸起的老式外观，
    配色和圆角都很难压住，看着很廉价。

    ⚠️ 页面必须放在一个**独立的 content 容器**里。
    如果让 TabBar 和页面同为某个容器的子控件，`page.pack()` 会排在
    TabBar 之后，结果页面被挤到 Tab 栏的下方而不是右侧（踩过）。
    """

    def __init__(self, master, tabs, theme: Theme, content: tk.Frame, on_change=None):
        super().__init__(master, bg=C_BG_0, highlightthickness=0, bd=0)
        self.theme = theme
        self.tabs = tabs
        self.content = content
        self.on_change = on_change
        self.current = -1
        self._items = []

        inner = tk.Frame(self, bg=C_BG_0)
        inner.pack(fill="x", padx=SP_LG)

        for i, (label, _frame) in enumerate(tabs):
            holder = tk.Frame(inner, bg=C_BG_0)
            holder.pack(side="left", padx=(0, SP_LG + 4))
            lb = tk.Label(holder, text=label, bg=C_BG_0, fg=C_TEXT_2, font=(theme.font, 12))
            lb.pack(pady=(7, 5))
            ind = tk.Frame(holder, bg=C_BG_0, height=2)
            ind.pack(fill="x")
            for w in (holder, lb, ind):
                w.bind("<Button-1>", lambda e, idx=i: self.select(idx))
                w.configure(cursor="hand2")
            self._items.append((holder, lb, ind))

        # 不画整条分隔线：Tab 选中项的 2px 下划线本身就是视觉分界，
        # 再加一条通栏线会变成难看的"双线"。
        self.select(0)

    def select(self, idx: int):
        if idx == self.current:
            return
        for i, (_h, lb, ind) in enumerate(self._items):
            on = i == idx
            lb.configure(fg=C_PRIMARY if on else C_TEXT_2,
                         font=(self.theme.font, 12, "bold") if on else (self.theme.font, 12))
            ind.configure(bg=C_PRIMARY if on else C_BG_0)
            self.tabs[i][1].pack_forget()
        self.current = idx
        self.tabs[idx][1].pack(fill="both", expand=True)
        if self.on_change:
            self.on_change(idx)


class Sash(tk.Frame):
    """可拖拽的水平分隔条（放在日志区和上方内容之间）。

    为什么自己做而不是用 ttk.PanedWindow：
    PanedWindow 的 sash 在 Windows 上是系统灰、还带 3D 边框，
    和 Semi 风格放一起很难看，而且它的尺寸/颜色几乎不可控。
    这里就是一个 7px 高的 Frame + 一条居中的短横线，
    hover 时变主色、光标变上下箭头，视觉上更接近现代桌面应用。

    拖拽逻辑放在 App 里（on_drag 回调），因为"日志该多高"只有 App 知道。
    """

    def __init__(self, master, theme, on_drag, on_drag_end=None):
        bg = C_BG_0
        try:
            bg = master["bg"] if "bg" in master.keys() else C_BG_0
        except Exception:
            bg = C_BG_0
        super().__init__(master, bg=bg, height=6, highlightthickness=0, bd=0)
        self.pack_propagate(False)
        self.theme = theme
        self.on_drag = on_drag
        self.on_drag_end = on_drag_end
        self._hover = False

        self.cv = tk.Canvas(self, height=6, bg=bg, highlightthickness=0, bd=0)
        self.cv.pack(fill="both", expand=True)
        self.cv.bind("<Configure>", lambda e: self._draw())

        for w in (self, self.cv):
            w.bind("<Enter>", self._enter)
            w.bind("<Leave>", self._leave)
            w.bind("<Button-1>", self._press)
            w.bind("<B1-Motion>", self._motion)
            w.bind("<ButtonRelease-1>", self._release)

    def _draw(self):
        self.cv.delete("all")
        w = self.cv.winfo_width()
        if w < 20:
            return
        col = C_PRIMARY if self._hover else C_BORDER_STRONG
        # 居中的短横线（约 46px），比整条线更精致
        cx, half = w / 2, 23
        self.cv.create_line(cx - half, 3.5, cx + half, 3.5,
                            fill=col, width=3, capstyle="round")

    def _enter(self, _e):
        self._hover = True
        self._draw()
        self.cv.configure(cursor="sb_v_double_arrow")
        self.configure(cursor="sb_v_double_arrow")

    def _leave(self, _e):
        self._hover = False
        self._draw()

    def _press(self, e):
        self._hover = True
        self._draw()
        if self.on_drag:
            self.on_drag(e.y_root, start=True)

    def _motion(self, e):
        if self.on_drag:
            self.on_drag(e.y_root, start=False)

    def _release(self, _e):
        if self.on_drag_end:
            self.on_drag_end()


class Console(tk.Frame):
    def __init__(self, master, theme, height=220):
        try:
            mbg = master["bg"] if "bg" in master.keys() else C_BG_0
        except Exception:
            mbg = C_BG_0
        super().__init__(master, bg=mbg, highlightthickness=0, bd=0)

        # ⚠️ 关键：关掉尺寸传播，让 Console 自己的 height 说了算。
        #    否则高度由内部 Canvas 的 height 选项推导 —— 而 Canvas 的 height
        #    改了之后**不会**可靠地重新触发 pack 布局：pack 这边算出来的分配尺寸
        #    会一直停留在初始值，看起来就是"拖了没反应"（踩过）。
        #    自己管高度之后，set_height() 一次就能生效。
        self.pack_propagate(False)
        self.configure(height=height)

        self.cv = tk.Canvas(self, bg=mbg, highlightthickness=0, bd=0)
        self.cv.pack(fill="both", expand=True)
        self.inner = tk.Frame(self.cv, bg="#1e2229")
        self._win = self.cv.create_window(0, 0, window=self.inner, anchor="nw")

        self.text = tk.Text(
            self.inner, bg="#1e2229", fg="#cfd4da", insertbackground="#cfd4da",
            font=(FONT_MONO, 10), relief="flat", borderwidth=0, wrap="none",
            padx=14, pady=10, state="disabled", highlightthickness=0,
        )
        # 底部额外留 10px：贴到底时最后一行会在容器边缘被切掉一两个像素，
        # 看着就像"显示不全"。Text 自己的 pady 是上下对称且只收整数，
        # 所以用外层 Frame 的 pady 单独补下方，顺便留出人工滚动条的余地。
        self.text.pack(fill="both", expand=True, padx=2, pady=(2, 10))

        # 极简自绘滚动条：平时隐形，鼠标移进来才显示
        self.sb = tk.Canvas(self.cv, width=6, bg=mbg, highlightthickness=0, bd=0)
        self._sb_drag = None
        self.sb.bind("<Button-1>", self._sb_click)
        self.sb.bind("<B1-Motion>", self._sb_drag_to)
        self.sb.bind("<Enter>", lambda e: self._draw_sb(True))
        self.sb.bind("<Leave>", lambda e: self._draw_sb(False))
        self._sb_hover = False

        self.text.bind("<MouseWheel>", self._wheel)
        self.text.bind("<Configure>", lambda e: self._layout())
        self.cv.bind("<Configure>", lambda e: self._layout())
        self.text.bind("<KeyRelease>", lambda e: self._draw_sb(self._sb_hover))

        for tag, col in [
            ("cmd", "#7aa7ff"), ("ok", "#6ed48a"), ("warn", "#ffc069"),
            ("err", "#ff7b7b"), ("dim", "#8b929c"), ("info", "#cfd4da"),
        ]:
            self.text.tag_configure(tag, foreground=col)

        self._layout()

    # ---- 布局/滚动条 ----
    def _layout(self):
        w = self.cv.winfo_width()
        h = self.cv.winfo_height()
        if w < 4 or h < 4:
            return
        # ⚠️ 必须**同时**给出 width 和 height。
        #    Canvas 的 window item 如果只给宽度，内层 Frame 会按自己内容的高度排
        #    （Text 按行数长到几百像素），超出 Canvas 的部分就被直接裁掉 ——
        #    表现是"最后几行日志怎么滚都看不见"，而 Text 自己的 yview 却显示
        #    (0.0, 1.0) 好像全在可视区里，非常难查。这里把它钉死成 Canvas 的高度，
        #    Text 就只有一个屏幕高度，超出的行交给 Text 内部滚动。
        self.cv.itemconfigure(self._win, width=w, height=h)
        self.cv.coords(self._win, 0, 0)
        self.sb.place(relx=1.0, x=-8, y=6, width=5, height=max(10, h - 12), anchor="ne")
        self._draw_sb(self._sb_hover)

    def _draw_sb(self, show: bool):
        self._sb_hover = show
        self.sb.delete("all")
        h = max(10, self.cv.winfo_height() - 12)
        first, last = self.text.yview()
        if last - first >= 0.999:
            return  # 不需要滚动
        col = "#5a616b" if show else "#3a4049"
        top = first * h
        bot = last * h
        _rr(self.sb, 0, top, 5, bot, 2.5, fill=col, outline="")

    def _sb_click(self, e):
        frac = e.y / max(1, self.cv.winfo_height() - 12)
        self.text.yview_moveto(max(0.0, min(1.0, frac)))
        self._draw_sb(True)

    def _sb_drag_to(self, e):
        self._sb_click(e)

    def _wheel(self, e):
        self.text.yview_scroll(-1 if e.delta > 0 else 1, "units")
        self._draw_sb(self._sb_hover)
        return "break"

    # ---- 输出 ----
    def write(self, line: str):
        s = line.strip()
        if s.startswith("$") or "root@server$" in s:
            tag = "cmd"
        elif s.startswith(("✔", "[OK]", "OK ")):
            tag = "ok"
        elif s.startswith(("⚠", "[警告]", "WARN")):
            tag = "warn"
        elif s.startswith(("✘", "[X]", "Error", "error:", "Traceback")) or "失败" in s:
            tag = "err"
        elif s.startswith(("·", "（", "(", "#")):
            tag = "dim"
        else:
            tag = "info"
        self.text.configure(state="normal")
        self.text.insert("end", line + "\n", tag)
        self.text.see("end")
        self.text.configure(state="disabled")
        self._draw_sb(self._sb_hover)

    def clear(self):
        self.text.configure(state="normal")
        self.text.delete("1.0", "end")
        self.text.configure(state="disabled")
        self._draw_sb(False)

    def set_height(self, h: int) -> None:
        """设置日志区高度（由分隔条拖拽调用）。

        Console 关掉了 pack_propagate，所以改自己的 height 就够了，
        不需要再去动内部 Canvas。
        """
        h = max(60, int(h))
        self.configure(height=h)
        # Canvas 是 fill=both，会跟着外层走；这里顺带刷新一下滚动条
        self.cv.after_idle(self._layout)


# ==============================================================================
#  5. 主窗口
# ==============================================================================

class DeployToolApp:
    def __init__(self, root: tk.Tk, project_root: Path):
        self.root = root
        self.project_root = project_root
        self.cfg = load_config(project_root)
        self.backend = Backend(project_root, self.cfg)

        self.theme = Theme(root)
        self.q: "queue.Queue[str]" = queue.Queue()
        self.cancel = threading.Event()
        self.worker: Optional[threading.Thread] = None
        self.busy = False

        self.var_host = tk.StringVar(value=self.cfg.server_host)
        self.var_user = tk.StringVar(value=self.cfg.server_user)
        self.var_port = tk.StringVar(value=str(self.cfg.server_port))
        self.var_password = tk.StringVar()
        self.var_html_root = tk.StringVar(value=self.cfg.server_html_root)
        self.var_skip_build = tk.BooleanVar(value=False)
        self.var_ssl_domain = tk.StringVar()
        self.var_ssl_email = tk.StringVar()
        self.var_ssl_method = tk.StringVar(value="webroot")
        self.var_ssl_staging = tk.BooleanVar(value=False)
        self.var_webroot = tk.StringVar(value="/usr/share/nginx/html")
        # Let's Encrypt：cert-name + 导出（改名成 .crt/.key 并换目录）
        self.var_le_cert_name = tk.StringVar(value="")
        self.var_le_export = tk.BooleanVar(value=True)
        self.var_le_export_dir = tk.StringVar(value="/etc/nginx/ssl")
        self.var_le_export_name = tk.StringVar(value="")
        # 本地生成证书
        self.var_cert_mode = tk.StringVar(value="local")
        self.var_cert_name = tk.StringVar(value="fishdream.xyz")
        self.var_cert_domains = tk.StringVar(value="")
        self.var_cert_days = tk.StringVar(value="3650")
        self.var_cert_key = tk.StringVar(value="RSA 2048")
        self.var_cert_org = tk.StringVar(value="")
        self.var_cert_out = tk.StringVar(value=str(project_root / "certs"))
        self._last_cert: Optional[dict] = None
        self._last_snippet: str = ""
        self.var_local_dir = tk.StringVar(value=str(project_root / "dist"))
        self.var_remote_dir = tk.StringVar(value=self.cfg.server_html_root)
        # 日志区高度：默认 240，去掉环境卡片后正好把执行日志露出来；可拖拽调整并记住
        self.console_h = 240
        self._drag_base = None
        # 自动连接 / 环境探测 / obsutil 提示的状态位
        self._auto_connect_done = False
        self._obsutil_prompted = False
        self._env_cache: dict = {}
        self._load_saved()

        self._build()
        self._refresh_env()
        self._pump()
        # 焦点放在根窗口：否则 Tk 可能把焦点给「服务器」卡片里的第一个 Entry，
        # 导致左侧滚动列为了显示它而自动下滚，「构建」卡片被顶出视野。
        self.root.focus_set()
        self.root.protocol("WM_DELETE_WINDOW", self._close)

        # 布局完成后再按内容自动定高。放在 after_idle 是因为此时控件才真正算过尺寸。
        self.root.after_idle(self._fit_window_height)
        # 首次 after_idle 时滚动区域的 scrollregion 可能还没算出来，隔一会儿再量一次
        self.root.after(700, self._fit_window_height)
        self.root.after(1400, self._fit_window_height)
        # 等自动连接和定高都稳定后，把两列滚动位置复位到顶部
        self.root.after(1700, self._scroll_columns_top)

        # 启动后自动连服务器，并探测 nginx / 站点目录 / 证书。
        # 延迟一点，让窗口先画出来，用户能看到"正在连接"的过程。
        self.root.after(700, self._auto_connect)
        # obsutil 缺失时给一个可下载的提示（只提示一次，不阻塞主流程）
        self.root.after(1800, self._maybe_prompt_obsutil)

    # ---------------- 窗口高度自适应 ----------------
    def _walk(self, w, out=None):
        if out is None:
            out = []
        for c in w.winfo_children():
            out.append(c)
            self._walk(c, out)
        return out

    def _max_tab_content_height(self) -> int:
        """量出**当前显示页**里"最高那一列"需要多少内容高度。

        只统计已映射（winfo_ismapped）的滚动列：隐藏的 SSL 页内容往往更高，
        如果把它也算进来，部署页就会按 SSL 页的高度开窗，底部空出一大块。
        """
        best = 0
        for w in self._walk(self.root):
            cv = getattr(w, "_scroll_canvas", None)
            if cv is None or not cv.winfo_ismapped():
                continue
                continue
            sr = cv.cget("scrollregion")
            if not sr:
                continue
            try:
                need = float(str(sr).split()[3])
            except (ValueError, IndexError):
                continue
            best = max(best, need)
        return int(best)

    def _on_tab_change(self, _idx: int) -> None:
        """切换 Tab 后按新页面的内容高度重新定高，让日志始终紧贴内容。"""
        self.root.after(60, self._fit_window_height)

    def _fit_window_height(self) -> None:
        """按内容把窗口调到刚好装得下，避免出现"按钮被裁掉"或"大片空白"。

        为什么要自动算：本工具纵向元素不少（两张表单 + 日志区 + 状态栏），
        写死窗口高度的话，换个屏幕要么内容被压缩、要么留一大块空白。
        自动量一次就都合适了 —— 这正是之前来回调 15px 想解决的问题。
        """
        try:
            need = self._max_tab_content_height()
            if need < 100:
                return
            # chrome 用真实控件高度算，不再硬编码：顶栏 + 分隔线 + Tab + 内容上下边距
            # + 日志标题（含外边距）+ 拖拽条 + 日志区
            chrome = (
                self.head.winfo_height() + 1
                + self.tabbar.winfo_height()
                + 2 * SP_MD
                + self.loghead.winfo_height() + SP_MD + 3
                + self.sash.winfo_height()
                + self.console_h
            )
            target = need + chrome + 6
            avail = self.root.winfo_screenheight() - 70   # 给任务栏/标题栏留余量
            # 上限 940：内容不够高时不要把窗口撑到贴满屏幕，把空间留给执行日志
            target = max(720, min(target, min(avail, 940)))
            cur = self.root.winfo_height()
            if abs(target - cur) > 8:
                # 从当前 geometry 里取宽度/坐标，而不是 winfo_width()：
                # 窗口还没完成映射时 winfo_width() 会返回控件的请求宽度（可能上千），
                # 用它回写 geometry 会把窗口越撑越宽。
                geo = self.root.geometry()
                m = re.match(r"(\d+)x(\d+)([+-]\d+)([+-]\d+)", geo)
                if m:
                    w, x, y = int(m.group(1)), int(m.group(3)), int(m.group(4))
                else:
                    w = self.root.winfo_width()
                    x, y = self.root.winfo_x(), max(0, self.root.winfo_y())
                w = min(w, self.root.winfo_screenwidth() - 40)
                self.root.geometry(f"{w}x{target}+{x}+{y}")
        except Exception:
            pass

    # ---------------- 持久化 ----------------
    def _scroll_columns_top(self) -> None:
        """把左右两列的滚动位置复位到顶部。

        启动时焦点/布局变化可能让滚动列自动下滚（第一张「构建」卡片被顶出视野），
        这里在窗口稳定后统一复位一次；之后用户自己滚就不再干预。
        """
        for w in self._walk(self.root):
            cv = getattr(w, "_scroll_canvas", None)
            if cv is not None:
                try:
                    cv.yview_moveto(0)
                except Exception:
                    pass

    def _load_saved(self):
        if not CONFIG_FILE.exists():
            # 没有配置文件也必须走一遍默认主机兜底（默认值本身已是 192.168.1.36）
            if (self.var_host.get() or "").strip() in ("", LEGACY_SERVER_HOST):
                self.var_host.set(DEFAULT_SERVER_HOST)
            return
        try:
            d = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
            for key, var in [
                ("host", self.var_host), ("user", self.var_user), ("port", self.var_port),
                ("html_root", self.var_html_root), ("ssl_domain", self.var_ssl_domain),
                ("ssl_email", self.var_ssl_email), ("webroot", self.var_webroot),
                ("cert_mode", self.var_cert_mode), ("cert_name", self.var_cert_name),
                ("cert_domains", self.var_cert_domains), ("cert_days", self.var_cert_days),
                ("cert_key", self.var_cert_key), ("cert_org", self.var_cert_org),
                ("cert_out", self.var_cert_out),
                ("le_cert_name", self.var_le_cert_name),
                ("le_export_dir", self.var_le_export_dir),
                ("le_export_name", self.var_le_export_name),
            ]:
                if d.get(key):
                    var.set(d[key])
            if d.get("ssl_method"):
                self.var_ssl_method.set(d["ssl_method"])
            # 日志区高度（用户拖过就记住）
            if d.get("console_h"):
                try:
                    # 历史配置里可能存着特别高的值，封顶 260，避免再挤掉上方表单
                    self.console_h = max(70, min(260, int(d["console_h"])))
                except (TypeError, ValueError):
                    pass
        except Exception:
            pass

        # 历史配置里可能还存着旧云服务器地址，统一回落到当前默认主机
        if (self.var_host.get() or "").strip() in ("", LEGACY_SERVER_HOST):
            self.var_host.set(DEFAULT_SERVER_HOST)

    def _save(self):
        try:
            # 先读回已有配置，避免把别的键（例如用户拖过的 console_h）冲掉
            data = {}
            if CONFIG_FILE.exists():
                try:
                    data = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
                except Exception:
                    data = {}
            data.update({
                "host": self.var_host.get(), "user": self.var_user.get(),
                "port": self.var_port.get(), "html_root": self.var_html_root.get(),
                "ssl_domain": self.var_ssl_domain.get(), "ssl_email": self.var_ssl_email.get(),
                "ssl_method": self.var_ssl_method.get(), "webroot": self.var_webroot.get(),
                "cert_mode": self.var_cert_mode.get(), "cert_name": self.var_cert_name.get(),
                "cert_domains": self.var_cert_domains.get(), "cert_days": self.var_cert_days.get(),
                "cert_key": self.var_cert_key.get(), "cert_org": self.var_cert_org.get(),
                "cert_out": self.var_cert_out.get(),
                "le_cert_name": self.var_le_cert_name.get(),
                "le_export_dir": self.var_le_export_dir.get(),
                "le_export_name": self.var_le_export_name.get(),
                "console_h": int(self.console_h),
            })
            CONFIG_FILE.write_text(json.dumps(data, indent=2, ensure_ascii=False),
                                   encoding="utf-8")
            self.log("✔ 设置已保存（密码不保存）", "ok")
        except Exception as e:
            self.log(f"保存失败：{e}", "err")

    # ---------------- 布局 ----------------
    def _build(self):
        self.root.title(APP_TITLE)
        self.root.configure(bg=C_BG_0)
        sw, sh = self.root.winfo_screenwidth(), self.root.winfo_screenheight()
        # 字号收紧后不需要那么宽的窗口；宽度仍留足两列卡片
        w = min(1240, max(1040, sw - 160))
        # 高度先给一个合理的初值；真正合适的值由 _fit_window_height() 在布局完成后算
        h = min(900, max(720, sh - 130))
        self.root.geometry(f"{w}x{h}+{max(0, (sw - w) // 2)}+{max(0, (sh - h) // 2 - 20)}")
        self.root.minsize(1000, 660)

        # 顶栏
        head = tk.Frame(self.root, bg=C_BG_0, height=46)
        head.pack(fill="x")
        head.pack_propagate(False)
        self.head = head
        tk.Label(head, text="md2card", bg=C_BG_0, fg=C_PRIMARY,
                 font=(self.theme.font, 15, "bold")).pack(side="left", padx=(SP_LG, 6))
        tk.Label(head, text="部署工具", bg=C_BG_0, fg=C_TEXT_0,
                 font=(self.theme.font, 15)).pack(side="left")
        self.lbl_env = tk.Label(head, text="", bg=C_BG_0, fg=C_TEXT_3, font=(self.theme.font, 10))
        self.lbl_env.pack(side="right", padx=(0, SP_MD))

        # 右上角「? 使用说明」：打开内置帮助弹框
        SemiButton(head, "使用说明", self._show_help, "ghost", self.theme,
                   icon="?", small=True).pack(side="right", padx=(0, SP_MD))

        tk.Frame(self.root, bg=C_BORDER, height=1).pack(fill="x")

        # 先 pack 底部，保证日志区不被中间挤掉（pack 是先到先得）
        bottom = tk.Frame(self.root, bg=C_BG_0)
        bottom.pack(fill="x", side="bottom")

        # Tab 区。TabBar 和页面内容必须是「兄弟」，且 TabBar 先 pack，
        # 页面放进独立的 content 容器里，才不会被挤到 Tab 栏下方。
        tabbar_holder = tk.Frame(self.root, bg=C_BG_0)
        tabbar_holder.pack(fill="x")

        content = tk.Frame(self.root, bg=C_BG_0)
        content.pack(fill="both", expand=True)

        self.page_deploy = tk.Frame(content, bg=C_BG_0)
        self.page_ssl = tk.Frame(content, bg=C_BG_0)
        self.tabbar = TabBar(
            tabbar_holder,
            [("构建 / 上传", self.page_deploy), ("SSL 证书", self.page_ssl)],
            self.theme,
            content,
            on_change=self._on_tab_change,
        )
        self.tabbar.pack(fill="x")

        self._build_deploy(self.page_deploy)
        self._build_ssl(self.page_ssl)

        # 日志
        loghead = tk.Frame(bottom, bg=C_BG_0)
        loghead.pack(fill="x", padx=SP_LG, pady=(SP_MD, 4))
        self.loghead = loghead
        tk.Label(loghead, text="执行日志", bg=C_BG_0, fg=C_TEXT_1,
                 font=(self.theme.font, 12, "bold")).pack(side="left")
        self.lbl_status = tk.Label(loghead, text="就绪", bg=C_BG_0, fg=C_TEXT_3, font=(self.theme.font, 10))
        self.lbl_status.pack(side="left", padx=(10, 0), pady=(2, 0))
        self.btn_cancel = SemiButton(loghead, "中止", self._cancel, "secondary", self.theme, small=True)
        self.btn_cancel.pack(side="right")
        SemiButton(loghead, "清空", lambda: self.console.clear(), "secondary", self.theme, small=True).pack(
            side="right", padx=(0, 6))
        SemiButton(loghead, "复制全部", self._copy_log, "secondary", self.theme, small=True).pack(
            side="right", padx=(0, 6))
        self.btn_cancel.set_enabled(False)

        # 可拖拽的分隔条：向上拖 = 日志变高，向下拖 = 日志变矮
        self.sash = Sash(bottom, self.theme, on_drag=self._on_sash_drag,
                         on_drag_end=self._remember_console_height)
        self.sash.pack(fill="x", side="top")

        self.console = Console(bottom, self.theme, height=self.console_h)
        # pady 底部留 0：状态栏会紧贴其下，之前 SP_MD 的下边距让最后一行看着像被切了
        self.console.pack(fill="x", padx=SP_LG, pady=(0, 0))

    # ---------------- 页 1 ----------------
    def _build_deploy(self, page):
        wrap = tk.Frame(page, bg=C_BG_0)
        wrap.pack(fill="both", expand=True, padx=SP_LG, pady=SP_MD)

        # 两列都用滚动列：窗口变矮时保持卡片自然高度，而不是把内容裁掉
        left_holder, left = make_scroll_column(wrap)
        left_holder.pack(side="left", fill="both", expand=True)

        # 连接状态条：自动连接后一眼能看到「连的是哪台、有没有连上」
        self.conn_strip = tk.Frame(left, bg=C_PRIMARY_LIGHT)
        self.conn_strip.pack(fill="x", pady=(0, SP_MD))
        self.lbl_conn_strip = tk.Label(
            self.conn_strip, text="○ 未连接", bg=C_PRIMARY_LIGHT, fg=C_TEXT_2,
            font=(self.theme.font, 12, "bold"), anchor="w")
        self.lbl_conn_strip.pack(side="left", padx=10, pady=5)
        self.lbl_conn_host = tk.Label(
            self.conn_strip, text="", bg=C_PRIMARY_LIGHT, fg=C_TEXT_2,
            font=(FONT_MONO, 10), anchor="e")
        self.lbl_conn_host.pack(side="right", padx=10)

        right_holder, right = make_scroll_column(wrap)
        right_holder.pack(side="left", fill="both", expand=True, padx=(SP_MD, 0))

        # 服务器（连接 / 自动检测）放最前面：打开程序最关心「连上没、部署在哪」
        c3 = Card(left, "服务器", self.theme)
        c3.pack(fill="x")

        g = tk.Frame(c3.body, bg=C_BG_0)
        g.pack(fill="x")

        def lab(parent, t, r_, c_):
            tk.Label(parent, text=t, bg=C_BG_0, fg=C_TEXT_2,
                     font=(self.theme.font, 11)).grid(row=r_, column=c_, sticky="w", pady=2)

        def ent(parent, var, r_, c_, cspan=1, width=10, show=None):
            e = ttk.Entry(parent, textvariable=var, style="Semi.TEntry", width=width, show=show)
            e.grid(row=r_, column=c_, columnspan=cspan, sticky="ew", padx=(8, SP_MD), pady=2)
            return e

        lab(g, "主机", 0, 0); ent(g, self.var_host, 0, 1, 2, 26)
        lab(g, "端口", 0, 3); ent(g, self.var_port, 0, 4, 1, 8)
        lab(g, "用户", 1, 0); ent(g, self.var_user, 1, 1, 2, 26)
        lab(g, "密码(可选)", 1, 3); ent(g, self.var_password, 1, 4, 1, 12, show="●")
        lab(g, "站点目录", 2, 0); ent(g, self.var_html_root, 2, 1, 4, 40)
        g.columnconfigure(1, weight=1)
        g.columnconfigure(4, weight=1)

        # 密钥登录说明：密码留空即走 ~/.ssh 下的默认私钥，上传不需要再输密码
        tk.Label(c3.body,
                 text="密码留空 = 使用本机 SSH 密钥（~/.ssh/id_ed25519 等），已免密可直接连接。",
                 bg=C_BG_0, fg=C_TEXT_3, font=(self.theme.font, 10),
                 anchor="w", justify="left", wraplength=560).pack(fill="x", pady=(4, 0))

        r = tk.Frame(c3.body, bg=C_BG_0)
        r.pack(fill="x", pady=(8, 0))
        self.btn_conn = SemiButton(r, "连接", self._connect, "primary", self.theme)
        self.btn_conn.pack(side="left")
        SemiButton(r, "断开", self._disconnect, "secondary", self.theme).pack(side="left", padx=SP_SM)
        SemiButton(r, "重新检测", self._detect_now, "secondary", self.theme,
                   small=True).pack(side="left")
        self.lbl_conn = tk.Label(r, text="未连接", bg=C_BG_0, fg=C_TEXT_3, font=(self.theme.font, 11))
        self.lbl_conn.pack(side="left", padx=8)

        # 构建 / 上传合并成一张卡：少一个卡片头，首屏就能看全所有部署按钮
        c1 = Card(left, "构建 / 上传", self.theme)
        c1.pack(fill="x", pady=(SP_MD, 0))

        r = tk.Frame(c1.body, bg=C_BG_0)
        r.pack(fill="x")
        SemiButton(r, "开始构建", self._do_build, "primary", self.theme).pack(side="left")
        SemiButton(r, "打开 dist", self._open_dist, "secondary", self.theme).pack(side="left", padx=SP_SM)
        self.lbl_dist = tk.Label(r, text="", bg=C_BG_0, fg=C_TEXT_3, font=(self.theme.font, 10))
        self.lbl_dist.pack(side="left", padx=SP_SM)

        tk.Label(c1.body, text=self.cfg.obs_remote, bg=C_BG_0, fg=C_TEXT_3,
                 font=(self.theme.font, 10), anchor="w").pack(fill="x", pady=(6, 0))

        r = tk.Frame(c1.body, bg=C_BG_0)
        r.pack(fill="x", pady=(6, 2))
        SemiButton(r, "上传到 OBS", self._do_obs, "primary", self.theme).pack(side="left")
        SemiButton(r, "上传到服务器", self._do_html, "primary", self.theme).pack(side="left", padx=SP_SM)
        SemiButton(r, "一键部署", self._do_all, "ghost", self.theme).pack(side="left")
        # obsutil 缺失时才显示（_refresh_env 负责 pack / pack_forget）
        self.btn_obs_dl = SemiButton(r, "获取 obsutil", self._prompt_obsutil,
                                     "secondary", self.theme, small=True)
        self.lbl_obs_hint = tk.Label(c1.body, text="", bg=C_BG_0, fg=C_WARNING,
                                     font=(self.theme.font, 11), anchor="w", justify="left",
                                     wraplength=520)
        self.lbl_obs_hint.pack(fill="x", pady=(2, 0))
        SemiCheck(c1.body, "跳过构建（只上传已有 dist）", self.var_skip_build,
                  self.theme).pack(anchor="w", pady=(4, 0))

        # SSH 命令
        c4 = Card(right, "SSH 命令", self.theme)
        c4.pack(fill="x")
        r = tk.Frame(c4.body, bg=C_BG_0)
        r.pack(fill="x")
        self.entry_cmd = ttk.Entry(r, style="Semi.TEntry")
        self.entry_cmd.pack(side="left", fill="x", expand=True)
        self.entry_cmd.bind("<Return>", lambda e: self._run_cmd())
        SemiButton(r, "执行", self._run_cmd, "primary", self.theme).pack(side="left", padx=(SP_SM, 0))
        r = tk.Frame(c4.body, bg=C_BG_0)
        r.pack(fill="x", pady=(8, 0))
        for t, cmd in [
            ("nginx 状态", "nginx -t && systemctl status nginx --no-pager | head -20"),
            ("重载 nginx", "nginx -s reload"),
            ("磁盘", "df -h / && du -sh /usr/share/nginx/html"),
        ]:
            SemiButton(r, t, lambda c=cmd: self._quick(c), "secondary", self.theme, small=True).pack(
                side="left", padx=(0, 6))

        # 文件传输
        c5 = Card(right, "文件传输", self.theme)
        c5.pack(fill="both", expand=True, pady=(SP_MD, 0))
        ft = tk.Frame(c5.body, bg=C_BG_0)
        ft.pack(fill="both", expand=True)

        lf = tk.Frame(ft, bg=C_BG_0)
        lf.pack(side="left", fill="both", expand=True)
        tk.Label(lf, text="本地", bg=C_BG_0, fg=C_TEXT_2, font=(self.theme.font, 11, "bold")).pack(anchor="w")
        pr = tk.Frame(lf, bg=C_BG_0)
        pr.pack(fill="x", pady=(6, 6))
        ttk.Entry(pr, textvariable=self.var_local_dir, style="Semi.TEntry").pack(side="left", fill="x", expand=True)
        SemiButton(pr, "…", self._pick_local, "secondary", self.theme, small=True, width=36).pack(side="left", padx=(4, 0))
        self.tree_local = self._tree(lf)
        self.tree_local.bind("<Double-1>", self._local_dbl)

        mid = tk.Frame(ft, bg=C_BG_0, width=96)
        mid.pack(side="left", fill="y", padx=SP_SM)
        mid.pack_propagate(False)
        tk.Frame(mid, bg=C_BG_0, height=30).pack()
        SemiButton(mid, "上传 →", self._up_sel, "primary", self.theme, small=True, width=88).pack(pady=(6, 3))
        SemiButton(mid, "← 下载", self._down_sel, "primary", self.theme, small=True, width=88).pack(pady=3)
        SemiButton(mid, "刷新", self._refresh_trees, "secondary", self.theme, small=True, width=88).pack(pady=3)

        rf = tk.Frame(ft, bg=C_BG_0)
        rf.pack(side="left", fill="both", expand=True)
        tk.Label(rf, text="远程", bg=C_BG_0, fg=C_TEXT_2, font=(self.theme.font, 11, "bold")).pack(anchor="w")
        pr = tk.Frame(rf, bg=C_BG_0)
        pr.pack(fill="x", pady=(6, 6))
        e = ttk.Entry(pr, textvariable=self.var_remote_dir, style="Semi.TEntry")
        e.pack(side="left", fill="x", expand=True)
        e.bind("<Return>", lambda ev: self._refresh_remote())
        SemiButton(pr, "↑", self._up_dir, "secondary", self.theme, small=True, width=36).pack(side="left", padx=(4, 0))
        self.tree_remote = self._tree(rf)
        self.tree_remote.bind("<Double-1>", self._remote_dbl)

    def _tree(self, parent) -> ttk.Treeview:
        holder = tk.Frame(parent, bg=C_BORDER)
        holder.pack(fill="both", expand=True)
        inner = tk.Frame(holder, bg=C_BG_0)
        inner.pack(fill="both", expand=True, padx=1, pady=1)
        tv = ttk.Treeview(inner, columns=("size",), style="Semi.Treeview", show="tree headings", height=5)
        tv.heading("#0", text="名称", anchor="w")
        tv.heading("size", text="大小", anchor="e")
        tv.column("#0", width=170, anchor="w")
        tv.column("size", width=64, anchor="e", stretch=False)
        tv.pack(fill="both", expand=True)
        return tv

    # ---------------- 页 2 ----------------
    def _build_ssl(self, page):
        wrap = tk.Frame(page, bg=C_BG_0)
        wrap.pack(fill="both", expand=True, padx=SP_LG, pady=SP_MD)

        left_holder, left = make_scroll_column(wrap)
        left_holder.pack(side="left", fill="both", expand=True)

        right_holder, right = make_scroll_column(wrap)
        right_holder.pack(side="left", fill="both", expand=True, padx=(SP_MD, 0))

        # ============ 左列：方式切换 + 对应表单 ============
        c0 = Card(left, "证书方式", self.theme)
        c0.pack(fill="x")
        SemiRadioRow(c0.body, [
            ("local", "本地生成自签证书（.crt + .key）"),
            ("le", "Let's Encrypt 免费证书（浏览器信任）"),
        ], self.var_cert_mode, self.theme).pack(anchor="w")
        self.hint_mode = tk.Label(c0.body, text="", bg=C_BG_0, fg=C_TEXT_3,
                                  font=(self.theme.font, 11), anchor="w", justify="left")
        self.hint_mode.pack(fill="x", pady=(6, 0))

        # ---------- 表单 A：本地生成 ----------
        self.card_local = Card(left, "本地生成", self.theme)
        gl = tk.Frame(self.card_local.body, bg=C_BG_0)
        gl.pack(fill="x")

        form_row(gl, "证书名", lambda: ttk.Entry(gl, textvariable=self.var_cert_name,
                                                style="Semi.TEntry"), self.theme, 0,
                 hint="决定文件名：<证书名>.crt 和 <证书名>.key")
        form_row(gl, "域名", lambda: ttk.Entry(gl, textvariable=self.var_cert_domains,
                                              style="Semi.TEntry"), self.theme, 2,
                 hint="多个用逗号分隔；IP 也可以（会正确写进 SAN）")
        form_row(gl, "有效期(天)", lambda: ttk.Entry(gl, textvariable=self.var_cert_days,
                                                  style="Semi.TEntry", width=10),
                 self.theme, 4, hint="默认 3650 天（10 年）")
        form_row(gl, "密钥", lambda: ttk.Combobox(gl, textvariable=self.var_cert_key,
                                                 style="Semi.TCombobox", state="readonly",
                                                 values=["RSA 2048", "RSA 4096", "ECDSA P-256"]),
                 self.theme, 6)
        form_row(gl, "组织(可选)", lambda: ttk.Entry(gl, textvariable=self.var_cert_org,
                                                  style="Semi.TEntry"), self.theme, 8)
        # 「输出目录」故意不放进表单：默认就是 <项目根>/certs，
        # 用「打开目录」按钮访问即可。少一行能让操作按钮留在首屏可见范围内。

        r = tk.Frame(self.card_local.body, bg=C_BG_0)
        r.pack(fill="x", pady=(8, 0))
        SemiButton(r, "生成证书", self._gen_local_cert, "primary", self.theme).pack(side="left")
        SemiButton(r, "打开目录", self._open_cert_dir, "secondary", self.theme).pack(side="left", padx=SP_SM)
        self.btn_cert_upload = SemiButton(r, "上传到服务器", self._upload_local_cert,
                                          "secondary", self.theme)
        self.btn_cert_upload.pack(side="left")

        # ---------- 表单 B：Let's Encrypt ----------
        self.card_le = Card(left, "Let's Encrypt", self.theme)
        g = tk.Frame(self.card_le.body, bg=C_BG_0)
        g.pack(fill="x")

        # 域名 + 邮箱 并排（都是短输入，省一行）
        form_row2(
            g, "域名", lambda: ttk.Entry(g, textvariable=self.var_ssl_domain, style="Semi.TEntry"),
            "邮箱", lambda: ttk.Entry(g, textvariable=self.var_ssl_email, style="Semi.TEntry"),
            self.theme, 0,
        )
        # 证书名 + 网站根 并排
        form_row2(
            g, "证书名", lambda: ttk.Entry(g, textvariable=self.var_le_cert_name, style="Semi.TEntry"),
            "网站根", lambda: ttk.Entry(g, textvariable=self.var_webroot, style="Semi.TEntry"),
            self.theme, 1,
        )
        tk.Label(g, text="证书名 = certbot --cert-name，决定 live/<证书名>/ 目录", bg=C_BG_0, fg=C_TEXT_3,
                 font=(self.theme.font, 11), anchor="w",
                 justify="left").grid(row=3, column=1, columnspan=3, sticky="w", padx=(10, 0))

        form_row(g, "验证方式", lambda: SemiRadioRow(g, [
            ("webroot", "webroot（推荐）不断服"),
            ("standalone", "standalone 短暂停 nginx"),
            ("dns", "DNS-01 支持通配符，但不会自动续期"),
        ], self.var_ssl_method, self.theme), self.theme, 2)

        SemiCheck(self.card_le.body, "staging 测试环境（证书不被浏览器信任）",
                  self.var_ssl_staging, self.theme).pack(anchor="w", pady=(4, 0))

        # ---- 导出：把 certbot 的 pem 复制/改名成 .crt + .key ----
        self.var_le_export.trace_add("write", lambda *_: self._apply_export_state())
        SemiCheck(self.card_le.body, "导出为 .crt + .key（可改名 / 换目录）",
                  self.var_le_export, self.theme).pack(anchor="w", pady=(3, 0))

        self.export_box = tk.Frame(self.card_le.body, bg=C_BG_0)
        ge = tk.Frame(self.export_box, bg=C_BG_0)
        ge.pack(fill="x")
        form_row2(
            ge, "导出目录", lambda: ttk.Entry(ge, textvariable=self.var_le_export_dir, style="Semi.TEntry"),
            "文件名", lambda: ttk.Entry(ge, textvariable=self.var_le_export_name, style="Semi.TEntry"),
            self.theme, 0,
        )
        # 实时预览最终路径：比静态说明文字更有用，而且只占一行
        self.lbl_export_preview = tk.Label(ge, text="", bg=C_BG_0, fg=C_TEXT_3,
                                           font=(FONT_MONO, 10), anchor="w", justify="left",
                                           wraplength=520)
        self.lbl_export_preview.grid(row=1, column=1, columnspan=3, sticky="w", padx=(10, 0))
        for _v in (self.var_le_export_dir, self.var_le_export_name,
                   self.var_le_cert_name, self.var_ssl_domain):
            _v.trace_add("write", lambda *_: self._update_export_preview())

        r = tk.Frame(self.card_le.body, bg=C_BG_0)
        r.pack(fill="x", pady=(10, 0))
        SemiButton(r, "申请证书", self._issue, "primary", self.theme).pack(side="left")
        SemiButton(r, "检查环境", self._check_certbot, "secondary", self.theme).pack(side="left", padx=SP_SM)
        SemiButton(r, "续期测试", self._renew_test, "secondary", self.theme).pack(side="left")

        self._apply_export_state()

        # ============ 右列：证书列表 + 提示 ============
        c2 = Card(right, "服务器上的证书", self.theme)
        c2.pack(fill="x")
        self.tree_certs = self._tree(c2.body)
        r = tk.Frame(c2.body, bg=C_BG_0)
        r.pack(fill="x", pady=(8, 0))
        SemiButton(r, "下载到本地", self._down_cert, "primary", self.theme, small=True).pack(side="left")
        SemiButton(r, "刷新", self._list_certs, "secondary", self.theme, small=True).pack(side="left", padx=SP_SM)

        c3 = Card(right, "nginx 配置", self.theme)
        c3.pack(fill="both", expand=True, pady=(SP_MD, 0))
        self.txt_snippet = tk.Text(
            c3.body, height=6, bg=C_BG_1, fg=C_TEXT_1, font=(FONT_MONO, 10),
            relief="flat", borderwidth=0, wrap="none", padx=10, pady=8,
            highlightthickness=0,
        )
        self.txt_snippet.pack(fill="both", expand=True)
        r = tk.Frame(c3.body, bg=C_BG_0)
        r.pack(fill="x", pady=(8, 0))
        SemiButton(r, "复制配置", self._copy_snippet, "secondary", self.theme, small=True).pack(side="left")
        self._set_snippet("# 生成证书后，这里会显示可直接粘进 nginx 的配置片段")

        self.var_cert_mode.trace_add("write", lambda *_: self._apply_cert_mode())
        self._apply_cert_mode()

    def _apply_cert_mode(self):
        """切换两种证书方式：只显示对应的表单卡片"""
        mode = self.var_cert_mode.get()
        if mode == "local":
            self.card_le.pack_forget()
            self.card_local.pack(fill="x", pady=(SP_MD, 0))
            self.hint_mode.configure(
                text="在自己电脑上生成 .crt + .key，不需要联网。"
                     "自签证书浏览器默认不信任，适合内网/测试。")
        else:
            self.card_local.pack_forget()
            self.card_le.pack(fill="x", pady=(SP_MD, 0))
            self.hint_mode.configure(
                text="在服务器上通过 certbot 签发受浏览器信任的免费证书，需要先连接服务器。")

    def _set_snippet(self, text: str):
        self._last_snippet = text
        self.txt_snippet.configure(state="normal")
        self.txt_snippet.delete("1.0", "end")
        self.txt_snippet.insert("1.0", text)
        self.txt_snippet.configure(state="disabled")

    def _copy_snippet(self):
        try:
            self.clipboard_clear()
            self.clipboard_append(self.txt_snippet.get("1.0", "end").strip())
            self.log("✔ nginx 配置已复制到剪贴板", "ok")
        except Exception as e:
            self.log(f"复制失败：{e}", "err")

    # ---------------- 输出 ----------------
    def log(self, line: str, tag: str = "info"):
        self.q.put(line)

    def _pump(self):
        """主线程里唯一的事件泵：把工作线程投递的日志和回调都消费掉。

        ⚠️ tkinter 不是线程安全的。工作线程里**不能**：
             · 读/写任何 Tk 变量（.get()/.set()）→ "main thread is not in main loop"
             · 调用 root.after()  → 同样报上面这个错
        正确做法只有一个：工作线程只往 queue 里放东西，
        主线程在 after 回调里取出并执行。所有跨线程的界面更新都走 _post()。
        """
        try:
            while True:
                item = self.q.get_nowait()
                if isinstance(item, tuple) and item and item[0] == "__call__":
                    fn = item[1]
                    try:
                        fn()
                    except Exception:
                        self.console.write(traceback.format_exc())
                else:
                    self.console.write(item)
        except queue.Empty:
            pass
        self.root.after(60, self._pump)

    def _post(self, fn):
        """从任意线程安全地把一个界面操排到主线程执行"""
        self.q.put(("__call__", fn))

    def _busy(self, on: bool, status: str = ""):
        self.busy = on
        self.btn_cancel.set_enabled(on)
        self.lbl_status.configure(text=status or ("处理中…" if on else "就绪"),
                                  fg=C_PRIMARY if on else C_TEXT_3)

    def _task(self, name, fn):
        if self.busy:
            return
        self.cancel.clear()
        self._busy(True, f"{name}…")
        self.log("")
        self.log(f"──────── {name} ────────", "cmd")

        def wrap():
            # 注意：这个函数跑在工作线程里，只能 log / _post，不能碰界面
            try:
                fn()
                self.log(f"✔ {name} 完成", "ok")
                self._post(lambda: self._busy(False, f"{name} 完成"))
            except CmdError as e:
                self.log(str(e), "err")
                self._post(lambda: self._busy(False, f"{name} 失败"))
            except TaskError as e:
                # 可预期失败：只打一行人话，不刷 traceback
                self.log(str(e), "err")
                self._post(lambda: self._busy(False, f"{name} 失败"))
            except Exception as e:
                self.log(f"✘ {e}", "err")
                self.log(traceback.format_exc(), "err")
                self._post(lambda: self._busy(False, f"{name} 失败"))
            finally:
                self._post(self._refresh_env)

        self.worker = threading.Thread(target=wrap, daemon=True)
        self.worker.start()

    def _cancel(self):
        if self.busy:
            self.cancel.set()
            self.log("⚠ 已请求中止…", "warn")

    def _refresh_env(self):
        # obsutil 可能在运行期间被下载到 tools/obsutil，每次刷新都重新找一次
        self.backend.obsutil = find_obsutil(self.project_root)
        parts = [("obsutil", bool(self.backend.obsutil)), ("node", bool(shutil.which("node"))),
                 ("ssh", self.backend.ssh_available()), ("paramiko", self.backend.has_paramiko)]
        self.lbl_env.configure(text="  ·  ".join(("✔ " if ok else "✘ ") + n for n, ok in parts))

        connected = self.backend.connected
        host = (self.var_host.get() or "").strip()
        self.lbl_conn.configure(text="● 已连接" if connected else "○ 未连接",
                                fg=C_SUCCESS if connected else C_TEXT_3)
        if hasattr(self, "lbl_conn_strip"):
            self.lbl_conn_strip.configure(
                text="● 已连接服务器" if connected else "○ 未连接（启动后会自动连接）",
                fg=C_SUCCESS if connected else C_TEXT_2)
            self.lbl_conn_host.configure(text=f"{self.var_user.get()}@{host}:{self.var_port.get()}")

        # obsutil 缺失时在「上传」卡片里给出下载入口，存在时收起
        if hasattr(self, "btn_obs_dl"):
            if self.backend.obsutil:
                self.btn_obs_dl.pack_forget()
                self.lbl_obs_hint.configure(text="")
            else:
                self.btn_obs_dl.pack(side="left", padx=SP_SM)
                self.lbl_obs_hint.configure(
                    text="未检测到 obsutil：上传 OBS / 一键部署需要它，点「获取 obsutil」下载。")

        if self.backend.has_dist():
            idx = self.project_root / "dist" / "index.html"
            try:
                self.lbl_dist.configure(text=f"{idx.stat().st_size / 1024:.1f} KB")
            except OSError:
                self.lbl_dist.configure(text="")
        else:
            self.lbl_dist.configure(text="无产物")

    # ---------------- obsutil 提示 ----------------
    def _maybe_prompt_obsutil(self):
        """启动时只提示一次，不重复打扰。"""
        # 自动化测试 / 无人值守场景可以关掉弹窗
        if os.environ.get("MD2CARD_NO_OBS_PROMPT"):
            return
        if self.backend.obsutil or self._obsutil_prompted:
            return
        self._obsutil_prompted = True
        self._prompt_obsutil()

    def _prompt_obsutil(self):
        if self.backend.obsutil:
            messagebox.showinfo(APP_TITLE, f"已找到 obsutil：\n{self.backend.obsutil}")
            return

        target = self.project_root / "tools" / "obsutil"
        ok = messagebox.askyesno(
            APP_TITLE,
            "未检测到 obsutil（上传 OBS / 一键部署需要它）。\n\n"
            "下载后解压，把 obsutil.exe 放到：\n"
            f"{target}\n\n"
            "是否打开华为云官方下载页面？\n"
            f"Windows 直链（点「是」后会复制到剪贴板）：\n{OBSUTIL_ZIP_URL}")
        if not ok:
            return
        webbrowser.open(OBSUTIL_DOC_URL)
        try:
            self.root.clipboard_clear()
            self.root.clipboard_append(OBSUTIL_ZIP_URL)
        except Exception:
            pass
        self.log("已打开 obsutil 下载页，Windows 直链已复制到剪贴板", "dim")
        self.log(OBSUTIL_ZIP_URL, "dim")

    # ---------------- 动作 ----------------
    def _do_build(self):
        self._task("构建", lambda: run_stream(self.backend.build_command(), self.project_root,
                                              self.log, self.cancel))

    def _open_dist(self):
        d = self.project_root / "dist"
        if not d.exists():
            messagebox.showwarning(APP_TITLE, "还没有 dist")
            return
        os.startfile(str(d)) if os.name == "nt" else subprocess.Popen(["xdg-open", str(d)])

    def _do_obs(self):
        if not self.backend.obsutil:
            self._prompt_obsutil()
            return
        if not self.backend.has_dist():
            messagebox.showerror(APP_TITLE, "没有 dist 产物，先构建")
            return
        self._task("上传 OBS", lambda: run_stream(self.backend.obs_sync_command(),
                                                 self.project_root, self.log, self.cancel))

    def _do_html(self):
        if not self.backend.has_dist():
            messagebox.showerror(APP_TITLE, "没有 dist 产物，先构建")
            return
        idx = self.project_root / "dist" / "index.html"
        remote = f"{self.var_html_root.get().rstrip('/')}/index.html"

        def job():
            if self.backend.connected:
                self.backend.upload_file(idx, remote, self.log)
                self.log(f"✔ 已上传 {remote}", "ok")
            elif self.backend.has_paramiko:
                raise RuntimeError("请先点「连接」")
            else:
                run_stream(["scp", "-P", self.var_port.get(), str(idx),
                            f"{self.var_user.get()}@{self.var_host.get()}:{remote}"],
                           self.project_root, self.log, self.cancel)

        self._task("上传 index.html", job)

    def _do_all(self):
        if not self.backend.obsutil:
            self._prompt_obsutil()
            return
        idx = self.project_root / "dist" / "index.html"
        remote = f"{self.var_html_root.get().rstrip('/')}/index.html"
        skip_build = self.var_skip_build.get()

        def job():
            if not skip_build:
                run_stream(self.backend.build_command(), self.project_root, self.log, self.cancel)
            if not self.backend.obsutil:
                raise TaskError("找不到 obsutil，已中止（可点「获取 obsutil」下载）")
            run_stream(self.backend.obs_sync_command(), self.project_root, self.log, self.cancel)
            if self.backend.connected:
                self.backend.upload_file(idx, remote, self.log)
                self.log(f"✔ 已上传 {remote}", "ok")
            elif self.backend.has_paramiko:
                raise TaskError("请先连接服务器")
            else:
                run_stream(["scp", "-P", self.var_port.get(), str(idx),
                            f"{self.var_user.get()}@{self.var_host.get()}:{remote}"],
                           self.project_root, self.log, self.cancel)

        self._task("一键部署", job)

    # ---------------- 连接 / 环境检测 ----------------
    def _connect(self, auto: bool = False):
        self.backend.host = self.var_host.get().strip()
        self.backend.user = self.var_user.get().strip()
        self.backend.password = self.var_password.get()
        try:
            self.backend.port = int(self.var_port.get())
        except ValueError:
            messagebox.showerror(APP_TITLE, "端口必须是数字")
            return

        if not self.backend.has_paramiko:
            msg = "未安装 paramiko，无法连接服务器。请执行：python -m pip install paramiko"
            self.log("✘ " + msg, "err")
            if not auto:
                messagebox.showerror(APP_TITLE, msg)
            return

        name = "自动连接" if auto else "连接"

        def job():
            try:
                self.backend.connect(self.log)
                # 连上后立刻探测 nginx / 站点目录 / 证书，并回填到界面
                env = self.backend.detect_environment()
                self._post(lambda: self._apply_detection(env))
                self._post(self._after_connect)
            except Exception as e:
                self.log(f"✘ 连接失败：{e}", "err")
                if not auto:
                    self._post(lambda: messagebox.showerror(APP_TITLE, f"连接失败：\n{e}"))
                raise TaskError(f"{name}失败：{self.backend.host}")

        self._task(name, job)

    def _auto_connect(self):
        """程序启动后自动连接默认服务器（失败不弹窗，只写日志）。"""
        if self._auto_connect_done or self.busy:
            return
        host = (self.var_host.get() or "").strip()
        if not host:
            return
        self._auto_connect_done = True
        if not self.backend.has_paramiko:
            self.log("⚠ 未安装 paramiko，跳过自动连接（python -m pip install paramiko）", "warn")
            return
        self.log(f"启动自动连接 {self.var_user.get()}@{host}:{self.var_port.get()} …", "dim")
        self._connect(auto=True)

    def _detect_now(self):
        """手动重新探测服务器环境。"""
        if not self.backend.connected:
            messagebox.showinfo(APP_TITLE, "请先连接服务器")
            return

        def job():
            env = self.backend.detect_environment()
            self._post(lambda: self._apply_detection(env))
            self._post(self._after_connect)

        self._task("检测环境", job)

    def _apply_detection(self, env: dict) -> None:
        """把探测结果直接回填到表单（不再单独显示「服务器环境」卡片）。"""
        self._env_cache = env or {}
        e = self._env_cache

        # 自动回填表单：探测到了就覆盖，省得手动改
        web_root = (e.get("WEB_ROOT") or "").strip()
        if web_root:
            self.var_html_root.set(web_root)
            self.var_remote_dir.set(web_root)
            self.var_webroot.set(web_root)

        ssl_dir = (e.get("SSL_DIR") or "").strip()
        if ssl_dir:
            self.var_le_export_dir.set(ssl_dir)

        # 域名优先用主域名（fishdream.xyz），不要拿 home./api. 子域
        domain = (e.get("PRIMARY_DOMAIN") or "").strip()
        if not domain:
            names = (e.get("SERVER_NAMES") or "").split()
            domains = [n for n in names
                       if n and not n.startswith("_") and n not in ("localhost", "localhost.localdomain")]
            domain = domains[0] if domains else ""
        if domain:
            self.var_ssl_domain.set(domain)
            self.var_le_cert_name.set(domain)
            self.var_le_export_name.set(domain)
            self.var_cert_name.set(domain)

        if web_root or ssl_dir:
            self.log(
                "✔ 已回填：站点根目录 "
                f"{web_root or '（未检测到）'}；SSL 导出目录 {ssl_dir or '（未检测到）'}",
                "ok",
            )
        self._log_detection(e)

    def _log_detection(self, e: dict) -> None:
        self.log("", "info")
        self.log("──────── 服务器环境（已回填）────────", "cmd")
        for label, key in [
            ("系统", "OS_NAME"), ("nginx", "NGX_VER"), ("nginx 路径", "NGX_BIN"),
            ("配置文件", "NGX_CONF"), ("站点根目录", "WEB_ROOT"),
            ("SSL 证书", "CERT_LIST"), ("证书目录", "SSL_DIR"),
            ("证书文件", "SSL_FILES"), ("服务状态", "NGX_SERVICE"),
            ("server_name", "SERVER_NAMES"),
        ]:
            value = (e.get(key) or "").strip()
            if value:
                self.log(f"  {label}: {value}", "dim")
        cert_info = (e.get("CERT_INFO") or "").strip()
        if cert_info:
            for part in cert_info.split("|"):
                if part.strip():
                    self.log("  " + part.strip(), "dim")

    def _after_connect(self):
        """连接/检测完成后刷新远程目录与证书列表。

        延迟 250ms：此时 _task 还没把 busy 置回 False，直接调用会被 busy 挡掉。
        """
        self.var_remote_dir.set(self.var_html_root.get())
        self.root.after(250, self._refresh_remote)
        self.root.after(250, self._list_certs)

    def _disconnect(self):
        self.backend.disconnect()
        self.tree_remote.delete(*self.tree_remote.get_children())
        self.tree_certs.delete(*self.tree_certs.get_children())
        self._refresh_env()

    def _run_cmd(self):
        cmd = self.entry_cmd.get().strip()
        if cmd:
            self._quick(cmd)

    def _quick(self, cmd):
        if not self.backend.connected:
            messagebox.showinfo(APP_TITLE, "请先连接服务器")
            return
        self._task(cmd[:20], lambda: self.log(
            f"（退出码 {self.backend.exec_stream(cmd, self.log, self.cancel)}）", "dim"))

    # ---------------- 文件树 ----------------
    def _pick_local(self):
        d = filedialog.askdirectory(initialdir=self.var_local_dir.get() or str(self.project_root))
        if d:
            self.var_local_dir.set(d)
            self._refresh_local()

    def _refresh_local(self):
        self.tree_local.delete(*self.tree_local.get_children())
        base = Path(self.var_local_dir.get())
        if not base.is_dir():
            return
        try:
            items = sorted(base.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
        except OSError:
            return
        for p in items:
            if p.name.startswith("."):
                continue
            try:
                sz = "" if p.is_dir() else human(p.stat().st_size)
            except OSError:
                sz = ""
            self.tree_local.insert("", "end", text=("📁 " if p.is_dir() else "📄 ") + p.name,
                                   values=(sz,), tags=(str(p),))

    def _local_dbl(self, _e):
        s = self.tree_local.selection()
        if not s:
            return
        p = Path(self.tree_local.item(s[0])["tags"][0])
        if p.is_dir():
            self.var_local_dir.set(str(p))
            self._refresh_local()

    def _refresh_remote(self):
        self.tree_remote.delete(*self.tree_remote.get_children())
        if not self.backend.connected:
            return
        path = self.var_remote_dir.get().strip() or "/"

        def job():
            entries = self.backend.list_remote(path)

            def fill():
                for n, d, sz in entries:
                    self.tree_remote.insert("", "end", text=("📁 " if d else "📄 ") + n,
                                            values=("" if d else human(sz),),
                                            tags=(f"{path.rstrip('/')}/{n}",))
            self._post(fill)

        self._task("读取远程目录", job)

    def _remote_dbl(self, _e):
        s = self.tree_remote.selection()
        if not s:
            return
        it = self.tree_remote.item(s[0])
        if it["text"].startswith("📁"):
            self.var_remote_dir.set(it["tags"][0])
            self._refresh_remote()

    def _up_dir(self):
        cur = self.var_remote_dir.get().rstrip("/")
        if cur in ("", "/"):
            return
        self.var_remote_dir.set(str(Path(cur).parent).replace("\\", "/") or "/")
        self._refresh_remote()

    def _refresh_trees(self):
        self._refresh_local()
        self._refresh_remote()

    def _up_sel(self):
        if not self.backend.connected:
            messagebox.showinfo(APP_TITLE, "请先连接服务器")
            return
        s = self.tree_local.selection()
        if not s:
            messagebox.showinfo(APP_TITLE, "请在左侧选中文件")
            return
        local = Path(self.tree_local.item(s[0])["tags"][0])
        remote = f"{self.var_remote_dir.get().rstrip('/')}/{local.name}"
        self._task(f"上传 {local.name}", lambda: (
            self.backend.upload_file(local, remote, self.log),
            self.log(f"✔ {remote}", "ok"),
            self._post(self._refresh_remote)))

    def _down_sel(self):
        if not self.backend.connected:
            messagebox.showinfo(APP_TITLE, "请先连接服务器")
            return
        s = self.tree_remote.selection()
        if not s:
            messagebox.showinfo(APP_TITLE, "请在右侧选中文件")
            return
        it = self.tree_remote.item(s[0])
        if it["text"].startswith("📁"):
            messagebox.showinfo(APP_TITLE, "暂不支持整目录下载")
            return
        remote = it["tags"][0]
        local = Path(self.var_local_dir.get()) / Path(remote).name
        self._task(f"下载 {local.name}", lambda: (
            self.backend.download_file(remote, local, self.log),
            self.log(f"✔ {local}", "ok"),
            self._post(self._refresh_local)))

    # ---------------- SSL：本地生成 ----------------
    def _open_cert_dir(self):
        d = Path(self.var_cert_out.get() or (self.project_root / "certs"))
        d.mkdir(parents=True, exist_ok=True)
        os.startfile(str(d)) if os.name == "nt" else subprocess.Popen(["xdg-open", str(d)])

    def _gen_local_cert(self):
        name = self.var_cert_name.get().strip()
        domains = normalize_domains(self.var_cert_domains.get()) or normalize_domains(name)
        if not domains:
            messagebox.showerror(APP_TITLE, "请填证书名或域名")
            return
        try:
            days = int(self.var_cert_days.get())
            if days < 1:
                raise ValueError
        except ValueError:
            messagebox.showerror(APP_TITLE, "有效期必须是正整数天")
            return

        key_sel = self.var_cert_key.get()
        use_ecdsa = key_sel.startswith("ECDSA")
        key_size = 2048 if key_sel.endswith("2048") else 4096

        out_dir = Path(self.var_cert_out.get() or (self.project_root / "certs"))
        crt_existing = out_dir / f"{safe_name(name)}.crt"
        key_existing = out_dir / f"{safe_name(name)}.key"

        if crt_existing.exists() or key_existing.exists():
            if not messagebox.askyesno(
                APP_TITLE,
                f"以下文件已存在，会被覆盖：\n\n"
                f"  {crt_existing.name}\n  {key_existing.name}\n\n继续？",
            ):
                return

        # ⚠️ 所有 Tk 变量的 .get() 必须在**主线程**做完再传给工作线程。
        #    在后台线程里读 tk.StringVar 会抛
        #    "RuntimeError: main thread is not in main loop"。
        org = self.var_cert_org.get().strip()

        def job():
            self.log(f"生成证书：{name}", "info")
            self.log(f"  域名   {'、'.join(domains)}", "dim")
            self.log(f"  有效期 {days} 天 · {key_sel}", "dim")
            info = generate_self_signed(
                out_dir=out_dir,
                cert_name=name,
                domains=domains,
                days=days,
                key_size=key_size,
                org=org,
                use_ecdsa=use_ecdsa,
            )
            self._last_cert = info
            self.log(f"✔ {info['crt']}", "ok")
            self.log(f"✔ {info['key']}", "ok")
            self.log(f"  指纹 {info['fingerprint']}", "dim")
            self.log(f"  有效期 {info['not_before']} → {info['not_after']}", "dim")
            self.log("⚠ 自签证书浏览器默认不信任，会提示不安全；要绿锁请用 Let's Encrypt。", "warn")

            snippet = (
                f"# {name}  ({info['key_type']}, {info['not_before']} → {info['not_after']})\n"
                f"ssl_certificate     /etc/nginx/ssl/{info['crt'].name};\n"
                f"ssl_certificate_key /etc/nginx/ssl/{info['key'].name};\n"
                f"ssl_protocols       TLSv1.2 TLSv1.3;\n"
                f"ssl_ciphers         HIGH:!aNULL:!MD5;\n"
            )
            # 先存在实例上（测试与后续步骤都要用），再异步刷到界面上。
            # 界面更新必须回主线程，所以用 after(0)。
            self._last_snippet = snippet
            self._post(lambda: self._set_snippet(snippet))

        self._task("生成证书", job)

    def _upload_local_cert(self):
        """把刚生成的 .crt/.key 推到服务器 /etc/nginx/ssl/"""
        if not self._last_cert:
            messagebox.showinfo(APP_TITLE, "请先生成证书")
            return
        if not self.backend.connected:
            messagebox.showinfo(APP_TITLE, "请先在「构建 / 上传」页连接服务器")
            self.tabbar.select(0)
            return

        crt: Path = self._last_cert["crt"]
        key: Path = self._last_cert["key"]
        remote_dir = "/etc/nginx/ssl"

        if not messagebox.askyesno(
            APP_TITLE,
            f"上传到服务器？\n\n"
            f"  {crt.name}  →  {remote_dir}/\n"
            f"  {key.name}  →  {remote_dir}/\n\n"
            f"同名文件会被覆盖。",
        ):
            return

        def job():
            # 确保目录存在
            self.backend.exec(f"mkdir -p {remote_dir}")
            self.backend.upload_file(crt, f"{remote_dir}/{crt.name}", self.log)
            self.backend.upload_file(key, f"{remote_dir}/{key.name}", self.log)
            # 私钥收紧权限（否则 nginx 会警告 key file is world-readable）
            self.backend.exec(f"chmod 600 {remote_dir}/{key.name} && chmod 644 {remote_dir}/{crt.name}")
            self.log("✔ 权限已设置（key 600 / crt 644）", "ok")
            _c, out = self.backend.exec(f"ls -l {remote_dir}/{crt.name} {remote_dir}/{key.name}")
            self.log(out.strip(), "dim")
            self.log("下一步：把右侧配置片段粘进 nginx，然后 nginx -t && nginx -s reload", "warn")

        self._task("上传证书", job)

    # ---------------- SSL：Let's Encrypt ----------------
    def _need_conn(self) -> bool:
        if not self.backend.connected:
            messagebox.showinfo(APP_TITLE, "请先在「构建 / 上传」页连接服务器")
            self.tabbar.select(0)
            return False
        return True

    def _check_certbot(self):
        if not self._need_conn():
            return

        def job():
            _c, out = self.backend.exec("command -v certbot || echo NO; certbot --version 2>&1 | head -1")
            self.log(out.strip(), "info")
            if "NO" in out:
                self.log("未安装 certbot", "warn")
                self._post(self._ask_install)
        self._task("检查 certbot", job)

    def _ask_install(self):
        if not messagebox.askyesno(APP_TITLE, "服务器上没装 certbot，现在自动安装？"):
            return

        def job():
            s = ("set -e; if command -v apt-get >/dev/null; then apt-get update -qq && apt-get install -y certbot; "
                 "elif command -v dnf >/dev/null; then dnf install -y certbot; "
                 "elif command -v yum >/dev/null; then yum install -y certbot; "
                 "else echo UNSUPPORTED; exit 1; fi; certbot --version")
            code = self.backend.exec_stream(s, self.log, self.cancel, timeout=900)
            self.log("✔ 安装完成" if code == 0 else "✘ 安装失败", "ok" if code == 0 else "err")
        self._task("安装 certbot", job)

    def _apply_export_state(self):
        """勾选「导出」才显示导出目录/文件名两个输入框"""
        if self.var_le_export.get():
            self.export_box.pack(fill="x", pady=(6, 0))
            self._update_export_preview()
        else:
            self.export_box.pack_forget()

    def _update_export_preview(self):
        """把最终会生成的两个路径显示出来。

        比写一段静态说明有用得多：用户改目录/文件名时能立刻看到结果，
        也顺便说明「导出的是副本、原件仍在 live/」这件事。
        """
        try:
            cert_name = self.var_le_cert_name.get().strip() or \
                (self.var_ssl_domain.get().split(",")[0].strip() or "<域名>")
            exp_name = safe_name(self.var_le_export_name.get().strip() or cert_name)
            exp_dir = (self.var_le_export_dir.get().strip() or "/etc/nginx/ssl").rstrip("/")
            self.lbl_export_preview.configure(
                text=f"→ {exp_dir}/{exp_name}.crt / .key"
                     f"（副本，原件在 live/{cert_name}/）"
            )
        except Exception:
            pass

    def _issue(self):
        if not self._need_conn():
            return
        domains = self.var_ssl_domain.get().strip()
        email = self.var_ssl_email.get().strip()
        if not domains or not email:
            messagebox.showerror(APP_TITLE, "请填域名和邮箱")
            return
        dlist = [d.strip() for d in domains.split(",") if d.strip()]
        dargs = " ".join(f"-d {shlex.quote(d)}" for d in dlist)
        method = self.var_ssl_method.get()
        webroot = self.var_webroot.get().strip()
        staging = "--staging " if self.var_ssl_staging.get() else ""
        common = f"--email {shlex.quote(email)} --agree-tos --no-eff-email {staging}"

        # cert-name：决定 /etc/letsencrypt/live/<name>/ 目录名，也用于后续路径拼接。
        # 留空则 certbot 默认用第一个域名。不能含路径分隔符（certbot 会拒绝）。
        cert_name = self.var_le_cert_name.get().strip() or dlist[0]
        if "/" in cert_name or "\\" in cert_name:
            messagebox.showerror(APP_TITLE, "证书名不能包含 / 或 \\")
            return
        cname_arg = f"--cert-name {shlex.quote(cert_name)} "

        if method == "webroot":
            cmd = (f"mkdir -p {shlex.quote(webroot)}/.well-known/acme-challenge && "
                   f"certbot certonly --webroot -w {shlex.quote(webroot)} {dargs} "
                   f"{cname_arg}{common} --non-interactive")
        elif method == "standalone":
            cmd = f"certbot certonly --standalone {dargs} {cname_arg}{common} --non-interactive"
        else:
            cmd = f"certbot certonly --manual --preferred-challenges dns {dargs} {cname_arg}{common}"

        # 导出设置（在主线程先读完，工作线程不能碰 Tk 变量）
        do_export = self.var_le_export.get()
        exp_dir = self.var_le_export_dir.get().strip() or "/etc/nginx/ssl"
        exp_name = safe_name(self.var_le_export_name.get().strip() or cert_name)

        def job():
            self.log(f"域名 {', '.join(dlist)} · 方式 {method}", "info")
            self.log(f"证书名 {cert_name}（live 目录：/etc/letsencrypt/live/{cert_name}/）", "dim")
            code = self.backend.exec_stream(cmd, self.log, self.cancel, timeout=1800)
            if code != 0:
                raise RuntimeError(f"certbot 退出码 {code}")

            live = f"/etc/letsencrypt/live/{cert_name}"

            # ---- 导出：把 pem 复制/改名成 <名字>.crt + <名字>.key ----
            if do_export:
                self.log("", "info")
                self.log(f"导出为 .crt + .key → {exp_dir}/", "cmd")
                script = (
                    f"set -e; "
                    f"mkdir -p {shlex.quote(exp_dir)}; "
                    f"cp {shlex.quote(live)}/fullchain.pem {shlex.quote(exp_dir)}/{exp_name}.crt; "
                    f"cp {shlex.quote(live)}/privkey.pem  {shlex.quote(exp_dir)}/{exp_name}.key; "
                    f"chmod 644 {shlex.quote(exp_dir)}/{exp_name}.crt; "
                    f"chmod 600 {shlex.quote(exp_dir)}/{exp_name}.key; "
                    f"ls -l {shlex.quote(exp_dir)}/{exp_name}.crt {shlex.quote(exp_dir)}/{exp_name}.key"
                )
                if self.backend.exec_stream(script, self.log, self.cancel, timeout=120) != 0:
                    raise RuntimeError("导出失败（certbot 本身已成功，证书在 live 目录里是好的）")
                self.log(f"✔ {exp_dir}/{exp_name}.crt", "ok")
                self.log(f"✔ {exp_dir}/{exp_name}.key", "ok")
                self.log("说明：导出的是副本。原文件仍在 live/ 下，续期依赖它们，所以不能动。", "dim")

            # ---- 校验 + 生成 nginx 片段 ----
            crt_for_nginx = (f"{exp_dir}/{exp_name}.crt" if do_export else f"{live}/fullchain.pem")
            key_for_nginx = (f"{exp_dir}/{exp_name}.key" if do_export else f"{live}/privkey.pem")
            _c, out = self.backend.exec(
                f"openssl x509 -in {shlex.quote(crt_for_nginx)} -noout -subject -issuer -dates "
                f"-ext subjectAltName 2>&1 | head -20")
            self.log(out.strip(), "info")

            snippet = (
                f"# {cert_name}  (Let's Encrypt)\n"
                f"ssl_certificate     {crt_for_nginx};\n"
                f"ssl_certificate_key {key_for_nginx};\n"
                f"ssl_protocols       TLSv1.2 TLSv1.3;\n"
                f"ssl_ciphers         HIGH:!aNULL:!MD5;\n"
            )
            self._last_snippet = snippet
            self._post(lambda: self._set_snippet(snippet))
            self._log_paths(live, exp_dir if do_export else None, exp_name if do_export else None)
            if method == "dns":
                self.log("⚠ DNS-01 用 --manual 签的证书**不会自动续期**（certbot 需要人工加 TXT）。", "warn")
            else:
                self.log("续期由 certbot 的定时任务自动完成；「续期测试」可验证。", "dim")

        self._task("申请证书", job)

    def _log_paths(self, live, exp_dir, exp_name):
        """把关键路径打到日志，方便复制"""
        self.log("", "info")
        self.log("证书路径：", "warn")
        self.log(f"  live 目录（certbot 管理，续期用）  {live}/", "dim")
        if exp_dir:
            self.log(f"  导出副本（改名成 .crt/.key）      {exp_dir}/{exp_name}.crt", "dim")
            self.log(f"                                     {exp_dir}/{exp_name}.key", "dim")

    def _renew_test(self):
        if not self._need_conn():
            return
        self._task("续期测试", lambda: self.log(
            "✔ 通过" if self.backend.exec_stream("certbot renew --dry-run", self.log, self.cancel, 900) == 0
            else "✘ 失败", "ok"))

    def _list_certs(self):
        if not self.backend.connected:
            return

        def job():
            _c, out = self.backend.exec("ls -1 /etc/letsencrypt/live/ 2>/dev/null || true")
            names = [n.strip() for n in out.splitlines() if n.strip()]

            def fill():
                self.tree_certs.delete(*self.tree_certs.get_children())
                for n in names:
                    self.tree_certs.insert("", "end", text="🔒 " + n, values=("",),
                                           tags=(f"/etc/letsencrypt/live/{n}",))
            self._post(fill)
        self._task("读取证书", job)

    def _down_cert(self):
        if not self._need_conn():
            return
        s = self.tree_certs.selection()
        if not s:
            messagebox.showinfo(APP_TITLE, "请先选中一个证书")
            return
        base = self.tree_certs.item(s[0])["tags"][0]
        outdir = self.project_root / "certs" / base.rstrip("/").split("/")[-1]
        outdir.mkdir(parents=True, exist_ok=True)

        def job():
            for f in ("fullchain.pem", "privkey.pem", "chain.pem", "cert.pem"):
                r = f"{base}/{f}"
                if self.backend.sftp_exists(r):
                    self.backend.download_file(r, outdir / f, self.log)
            self.log(f"✔ 已保存到 {outdir}", "ok")
        self._task("下载证书", job)

    def _close(self):
        if self.busy and not messagebox.askyesno(APP_TITLE, "还有任务在跑，确定退出？"):
            return
        self.cancel.set()
        self.backend.disconnect()
        try:
            self.root.destroy()
        except Exception:
            pass

    # ---------------- 日志区高度 ----------------
    def _on_sash_drag(self, y_root: int, start: bool = False) -> None:
        """拖动分隔条调整日志高度。

        用鼠标的**屏幕绝对坐标**算，而不是控件相对坐标：
        拖动时窗口几何在变，相对坐标会跟着漂，手感会很怪。

        高度 = 起始高度 + 鼠标纵向位移。用"位移"而不是"鼠标到某条基准线的距离"，
        是因为 bottom 容器内部还有 loghead / sash / 状态栏几层，
        直接算绝对位置容易差几个像素导致拖不准；用位移就与内部结构无关了。
        """
        if start or self._drag_base is None:
            self._drag_base = (y_root, self.console_h)
            return
        y0, h0 = self._drag_base
        new_h = h0 + (y_root - y0)
        # 下限：至少能看到 3 行日志；上限：给上方内容留 180px
        new_h = max(70, min(new_h, self.root.winfo_height() - 180))
        if abs(new_h - self.console_h) < 1:
            return
        self.console_h = new_h
        self.console.set_height(new_h)

    def _remember_console_height(self) -> None:
        self._drag_base = None
        self._save_console_h = True
        # 顺手写回配置文件，下次打开保持同样高度
        try:
            data = {}
            if CONFIG_FILE.exists():
                data = json.loads(CONFIG_FILE.read_text(encoding="utf-8"))
            data["console_h"] = int(self.console_h)
            CONFIG_FILE.write_text(json.dumps(data, indent=2, ensure_ascii=False),
                                   encoding="utf-8")
        except Exception:
            pass

    def _copy_log(self) -> None:
        try:
            text = self.console.text.get("1.0", "end").rstrip()
            self.clipboard_clear()
            self.clipboard_append(text)
            self.lbl_status.configure(text=f"已复制 {len(text)} 字符", fg=C_SUCCESS)
            self.root.after(1600, lambda: self.lbl_status.configure(text="就绪", fg=C_TEXT_3))
        except Exception as e:
            self.log(f"复制失败：{e}", "err")

    # ---------------- 帮助 ----------------
    def _show_help(self):
        """打开内置使用说明。已开则置顶，不重复开。"""
        if getattr(self, "_help", None) is not None:
            try:
                self._help.lift()
                self._help.focus_force()
                return
            except Exception:
                self._help = None
        self._help = HelpDialog(self.root, self.theme)

        def on_destroy(_e=None):
            self._help = None
        self._help.bind("<Destroy>", on_destroy)


def human(n: int) -> str:
    if n < 1024:
        return f"{n} B"
    if n < 1024 ** 2:
        return f"{n / 1024:.0f} KB"
    if n < 1024 ** 3:
        return f"{n / 1024 ** 2:.1f} MB"
    return f"{n / 1024 ** 3:.2f} GB"


# ==============================================================================
#  5.5 本地证书生成
# ==============================================================================

def has_cryptography() -> bool:
    try:
        import cryptography  # noqa: F401
        return True
    except Exception:
        return False


def normalize_domains(raw: str) -> list[str]:
    """把用户输入拆成域名列表，顺手去掉 protocol / 路径 / 端口。"""
    out: list[str] = []
    for part in re.split(r"[,\s;，、]+", raw or ""):
        d = part.strip()
        if not d:
            continue
        d = re.sub(r"^https?://", "", d, flags=re.I)
        d = d.split("/")[0]
        d = re.sub(r":\d+$", "", d)
        d = d.strip(".")
        if d and d not in out:
            out.append(d)
    return out


def safe_name(name: str) -> str:
    """清洗证书名，作为文件名使用（同时防目录穿越）"""
    n = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "_", (name or "").strip())
    return n.strip(". ") or "server"


def generate_self_signed(
    out_dir: Path,
    cert_name: str,
    domains: list[str],
    days: int = 3650,
    key_size: int = 2048,
    org: str = "",
    use_ecdsa: bool = False,
) -> dict:
    """生成自签证书，写出 <cert_name>.crt 与 <cert_name>.key。

    为什么用 Python 的 cryptography 而不是调 openssl 命令：
    本机（以及大多数 Windows）根本没装 openssl。为了签一张自签证书去让用户
    装 OpenSSL 太重，而 cryptography 是纯 Python 轮子，pip 一行就有。

    为什么必须写 SAN：
    现代浏览器（Chrome 58+ / Safari）**完全忽略 CN**，只看 SubjectAlternativeName。
    只填 CN 的自签证书会直接报 NET::ERR_CERT_COMMON_NAME_INVALID ——
    这是自签证书最常见的坑，所以这里把域名全写进 SAN，CN 仅作展示。

    返回 dict: crt/key/domains/days/key_type/fingerprint/not_before/not_after
    """
    if not has_cryptography():
        raise RuntimeError("缺少 cryptography 模块。安装：python -m pip install cryptography")
    if not domains:
        raise ValueError("至少填一个域名")

    import datetime
    import ipaddress

    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec, rsa
    from cryptography.x509.oid import NameOID

    out_dir.mkdir(parents=True, exist_ok=True)
    name = safe_name(cert_name)
    crt_path = out_dir / f"{name}.crt"
    key_path = out_dir / f"{name}.key"

    # ---- 私钥 ----
    if use_ecdsa:
        key = ec.generate_private_key(ec.SECP256R1())
        key_type = "ECDSA P-256"
    else:
        key = rsa.generate_private_key(public_exponent=65537, key_size=int(key_size))
        key_type = f"RSA {key_size}"

    # ---- 主体（issuer == subject，因为自签）----
    attrs = []
    if org:
        attrs.append(x509.NameAttribute(NameOID.ORGANIZATION_NAME, org[:64]))
    attrs.append(x509.NameAttribute(NameOID.COMMON_NAME, domains[0][:64]))
    subject = x509.Name(attrs)

    # ---- SAN：IP 必须用 IPAddress，域名用 DNSName，写错浏览器就不认 ----
    alt: list[x509.GeneralName] = []
    for d in domains:
        try:
            alt.append(x509.IPAddress(ipaddress.ip_address(d)))
        except ValueError:
            alt.append(x509.DNSName(d))

    now = datetime.datetime.now(datetime.timezone.utc)
    builder = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(subject)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        # 往前 5 分钟，容忍客户端与生成机的时钟偏差
        .not_valid_before(now - datetime.timedelta(minutes=5))
        .not_valid_after(now + datetime.timedelta(days=int(days)))
        .add_extension(x509.SubjectAlternativeName(alt), critical=False)
        .add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
        .add_extension(
            x509.KeyUsage(
                digital_signature=True,
                content_commitment=False,
                key_encipherment=not use_ecdsa,   # ECDSA 不做密钥传输
                data_encipherment=False,
                key_agreement=False,
                key_cert_sign=True,
                crl_sign=True,
                encipher_only=False,
                decipher_only=False,
            ),
            critical=True,
        )
        .add_extension(
            x509.ExtendedKeyUsage([x509.oid.ExtendedKeyUsageOID.SERVER_AUTH]),
            critical=False,
        )
    )
    cert = builder.sign(key, hashes.SHA256())

    # ---- 写文件 ----
    crt_path.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
    key_path.write_bytes(
        key.private_bytes(
            encoding=serialization.Encoding.PEM,
            # 传统 PEM，nginx / Apache 直接认
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption(),
        )
    )
    try:
        if os.name != "nt":
            os.chmod(key_path, 0o600)   # 私钥只给属主读写
    except Exception:
        pass

    raw_fp = cert.fingerprint(hashes.SHA256()).hex()
    fp = ":".join(raw_fp[i:i + 2] for i in range(0, len(raw_fp), 2)).upper()

    return {
        "crt": crt_path,
        "key": key_path,
        "domains": domains,
        "days": int(days),
        "key_type": key_type,
        "fingerprint": fp,
        "not_before": (now - datetime.timedelta(minutes=5)).strftime("%Y-%m-%d"),
        "not_after": (now + datetime.timedelta(days=int(days))).strftime("%Y-%m-%d"),
    }


# ==============================================================================
#  5.6 通用小部件：表单行 / 帮助弹框
# ==============================================================================

def form_row(parent, label: str, widget_factory, theme: Theme, row: int,
             hint: str = "", label_w: int = 0):
    """一行"标签 + 控件"，可选下方灰色小字提示。所有表单都用它，保证间距一致。"""
    lb = tk.Label(parent, text=label, bg=C_BG_0, fg=C_TEXT_2, font=(theme.font, 11))
    if label_w:
        lb.configure(width=label_w, anchor="w")
    lb.grid(row=row * 2, column=0, sticky="nw", pady=(4, 0))

    w = widget_factory()
    w.grid(row=row * 2, column=1, sticky="ew", padx=(10, 0), pady=(4, 0))

    if hint:
        tk.Label(parent, text=hint, bg=C_BG_0, fg=C_TEXT_3, font=(theme.font, 10),
                 anchor="w", justify="left").grid(row=row * 2 + 1, column=1,
                                                  sticky="w", padx=(10, 0))
    parent.columnconfigure(1, weight=1)
    return w


def form_row2(parent, label_a, factory_a, label_b, factory_b, theme: Theme, row: int):
    """一行放两个"短标签 + 短控件"。

    为什么需要：本工具纵向空间很紧张（屏幕高度有限，下面还有日志区），
    证书名 / 密钥 这类窄字段单独占一行太浪费，两两并排能省一半高度。
    """
    r = row * 2
    tk.Label(parent, text=label_a, bg=C_BG_0, fg=C_TEXT_2,
             font=(theme.font, 11)).grid(row=r, column=0, sticky="nw", pady=(4, 0))
    wa = factory_a()
    wa.grid(row=r, column=1, sticky="ew", padx=(10, SP_MD), pady=(4, 0))

    tk.Label(parent, text=label_b, bg=C_BG_0, fg=C_TEXT_2,
             font=(theme.font, 11)).grid(row=r, column=2, sticky="nw", pady=(4, 0))
    wb = factory_b()
    wb.grid(row=r, column=3, sticky="ew", padx=(10, 0), pady=(4, 0))

    parent.columnconfigure(1, weight=1)
    parent.columnconfigure(3, weight=1)
    return wa, wb


HELP_TEXT = """
md2card 部署工具 · 使用说明
═══════════════════════════════════════════════════════════════

一、这个工具做什么
───────────────────────────────────────────────────────────────
把「打包 → 上传 → 部署 → 配证书」这一串手工操作收进一个面板。
底层用的还是项目里原有的那套命令，所以和命令行完全等价、可以混用。

架构前提（决定了下面所有操作的意义）：
  · 静态资源（JS/CSS/图片/字体）→ 华为云 OBS，再经 CDN 下发
  · index.html               → 1Mbps 服务器（唯一走服务器的文件）
  · /prod-api/**             → Nginx 归一化到 /v1/** 后反代本机 Go 服务(8899)
  · api.fishdream.xyz        → /v1/** 走 Go(8899)，/mini/** 走团购后端(9527)

服务器只有 1Mbps（约 128KB/s），所以「让服务器少传字节」是第一原则。


二、准备工作（只做一次）
───────────────────────────────────────────────────────────────
1. obsutil
   把 obsutil.exe 放到  tools/obsutil/  即可，工具会自动找到。
   然后配置 AK/SK：
       obsutil config -i=<AK> -k=<SK> -e=obs.cn-north-4.myhuaweicloud.com

2. paramiko（强烈建议装）
       python -m pip install paramiko
   装了才能用「SSH 命令」和「文件传输」；不装的话上传会退化成系统 scp，
   需要你手动输密码，而且看不到远程文件列表。

3. SSH 免密（可选但很省事）
   配好后密码留空即可自动登录：
       ssh-keygen -t ed25519
       type %USERPROFILE%\\.ssh\\id_ed25519.pub | ssh root@服务器IP "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"

顶栏右侧会显示 obsutil / node / ssh / paramiko 的可用状态，缺哪个一眼能看到。


三、【构建 / 上传】页
───────────────────────────────────────────────────────────────
「开始构建」
    执行 package.json 里的 build 脚本，产物在 dist/。
    注意：它直接调 node 执行脚本，不经过 yarn/npm（Windows 上它们是 .cmd，
    跨进程调用容易出问题）。

「上传到 OBS」
    把 dist/ 同步到 obs://<桶>/md2card/，自动带一年强缓存元数据
    （Cache-Control: public, max-age=31536000, immutable）。
    文件名带 contenthash，所以「内容不变就永不重下」是安全的。
    index.html 被排除在外 —— 它必须走服务器，否则用户永远拿不到新入口。

「上传到服务器」
    只传 dist/index.html（约 5KB）。这是唯一该走 1Mbps 服务器的文件。

「一键部署」
    上面三步串起来。勾「跳过构建」则复用现有 dist。

「服务器」区
    填主机/端口/用户/密码，点「连接」。连上后才能用 SSH 和文件传输。

「SSH 命令」
    直接执行任意命令，回车即执行。右边三个快捷键：
    nginx 状态 / 重载 nginx / 磁盘。

「文件传输」
    左边本地、右边远程，双击文件夹进入。
    选中文件后点「上传 →」或「← 下载」，点「刷新」重新读取。
    （目前不支持整目录下载，整目录请用 scp -r）


四、【SSL 证书】页
───────────────────────────────────────────────────────────────
两种方式，按需选一种：

① 本地生成（自签证书，.crt + .key）
   在自己电脑上生成，不需要联网、不需要连服务器。
   适合内网、测试环境、或者自建 CA。

   证书名     自己命名，决定文件名：<证书名>.crt / <证书名>.key
   域名       多个用逗号分隔，例如：
                  fishdream.xyz, www.fishdream.xyz, 192.168.1.36
               IP 也会被正确写进 SAN（浏览器认 IP 证书才不报错）
   有效期     默认 3650 天
   密钥        RSA 2048 / 4096 或 ECDSA P-256（更小更快）

   ⚠️ 生成的证书是自签的，浏览器默认**不信任**，会弹安全警告。
      要「绿锁」必须用下面的 Let's Encrypt。

   生成后可以点「上传到服务器」把 .crt/.key 一并推到服务器，
   日志区会给出可直接粘进 nginx 的配置片段。

② Let's Encrypt（受浏览器信任的免费证书）
   在服务器上通过 certbot 签发，需要先连接服务器。

   ⚠️ 关于文件名和路径（重要，很多人误解）：
      certbot 输出的文件名是**固定的 4 个**，无法改名：
          cert.pem  chain.pem  fullchain.pem  privkey.pem
      官方文档明确写了 certbot 没有 rename 功能。
      你**能**控制的是：
          · 「证书名」＝ --cert-name，决定目录名
                /etc/letsencrypt/live/<证书名>/
            留空则默认用第一个域名。
          · 「导出为 .crt + .key」＝ 签发完成后，工具把
                fullchain.pem 复制成 <文件名>.crt
                privkey.pem   复制成 <文件名>.key
            放到你指定的「导出目录」，「文件名」也可以自己起。

      ⚠️ 导出用的是 **cp（复制）不是 mv**。原文件必须留在 live/ 目录里，
         certbot 的自动续期依赖那条路径；移走或删掉会导致续期失败。

      验证方式（webroot / standalone / DNS）跟输出什么文件**无关**，
      三种方式产出的都是上面那 4 个固定名字，所以都能导出成 .crt/.key。

   webroot（推荐）   在网站根目录放校验文件，不断服、可自动续期。
                     要求 nginx 里有：
                         location /.well-known/acme-challenge/ { root <网站根>; }
                     本项目的 nginx.conf 已经包含。
   standalone        临时占用 80 端口，签发期间网站会短暂不可访问。
   DNS-01            手动去 DNS 控制台加 TXT 记录，可以签通配符 *.domain.com。
                     ⚠️ 用 --manual 签的证书**不会自动续期**，
                        续期时需要重新手动加 TXT 记录。

   签发完成后右侧会给出可直接粘进 nginx 的配置片段（指向导出后的 .crt/.key）。

   「检查环境」会检测并（经你确认后）自动安装 certbot。
   「续期测试」= certbot renew --dry-run，用来提前发现问题。


五、常见问题
───────────────────────────────────────────────────────────────
Q：部署完页面白屏？
   按顺序查：
   1) CDN 是否返回 Access-Control-Allow-Origin
      —— ES module 跨域加载必需，缺了整站白屏且只报 CORS 错
   2) index.html 引用的 JS 地址能不能打开（看浏览器 Network）
   3) index.html 是否为 no-cache —— 否则用户一直拿旧 html 找已删除的旧 JS

Q：刷新某个路由 404？
   nginx 的 try_files $uri $uri/ /index.html; 没生效。
   执行 nginx -t && nginx -s reload。

Q：报 Unexpected token '<'？
   浏览器把 HTML 当 JS 执行了。通常是拿了旧的 index.html，
   强刷（Ctrl+Shift+R）即可。nginx.conf 里已让 /js/ /css/ 直接返回 404
   而不是兜底成 index.html，就是为了避免这个坑。

Q：上传很慢？
   正常。OBS 首次同步要传十几 MB。之后就只传变化的文件了。

Q：配置从哪读的？
   优先 dist/deploy-meta.json（构建时生成，与实际打包结果一致）；
   没有则回退解析 src/common/deployConfig.ts。
   顶栏会显示当前用的是哪个。


六、和命令行工具的关系
───────────────────────────────────────────────────────────────
    面板                    命令行
    ─────────────────────  ──────────────────────
    一键部署                build.cmd
    开始构建                build.cmd --no-deploy
    上传到 OBS              obsutil sync dist/ obs://...
    上传 index.html         scp dist/index.html root@...:/usr/share/nginx/html/

改配置请改 src/common/deployConfig.ts（前端）和 fish-dream-go/.env（后端），
两边必须一致，否则会出现「产物传到 A 桶、html 指向 B 桶」的白屏。
"""


class HelpDialog(tk.Toplevel):
    """使用说明弹框（右上角「? 使用说明」打开）。

    做成模态是为了让用户看完再回去操作；内容较长所以内部可滚动。
    注意 pack 顺序：先 pack 底部按钮、再 pack 文本区，
    否则按钮会被文本区挤出窗口（和主窗口日志区是同一个坑）。
    """

    def __init__(self, master, theme: Theme):
        super().__init__(master)
        self.title("使用说明 — md2card 部署工具")
        self.configure(bg=C_BG_0)
        self.transient(master)

        W, H = 780, 660
        master.update_idletasks()
        try:
            mx, my = master.winfo_rootx(), master.winfo_rooty()
            mw, mh = master.winfo_width(), master.winfo_height()
            x, y = mx + (mw - W) // 2, my + (mh - H) // 2
        except Exception:
            x = y = 80
        sw, sh = self.winfo_screenwidth(), self.winfo_screenheight()
        x = max(0, min(x, sw - W))
        y = max(0, min(y, sh - H - 40))
        self.geometry(f"{W}x{H}+{x}+{y}")
        self.minsize(560, 400)

        # ---- 标题栏 ----
        head = tk.Frame(self, bg=C_BG_0)
        head.pack(fill="x", padx=20, pady=(16, 0))
        tk.Label(head, text="使用说明", bg=C_BG_0, fg=C_TEXT_0,
                 font=(theme.font, 16, "bold")).pack(side="left")
        tk.Label(head, text="按 Esc 或点右下角关闭", bg=C_BG_0, fg=C_TEXT_3,
                 font=(theme.font, 11)).pack(side="left", padx=(12, 0), pady=(4, 0))

        # ---- 底部按钮（先 pack，保证不被挤出窗口）----
        foot = tk.Frame(self, bg=C_BG_0)
        foot.pack(fill="x", side="bottom", padx=20, pady=(0, 16))
        SemiButton(foot, "关闭", self._close, "primary", theme).pack(side="right")
        SemiButton(foot, "复制全文", self._copy, "secondary", theme).pack(side="right", padx=(0, 8))
        tk.Frame(self, bg=C_BORDER, height=1).pack(fill="x", side="bottom", pady=(12, 12))

        # ---- 正文（可滚动）----
        holder = tk.Frame(self, bg=C_BG_0)
        holder.pack(fill="both", expand=True, padx=20)

        txt = tk.Text(
            holder, bg=C_BG_1, fg=C_TEXT_1, font=(theme.font, 11),
            relief="flat", borderwidth=0, wrap="word",
            padx=14, pady=12, spacing1=1, spacing3=3,
            highlightthickness=0,
        )
        canvas_sb = tk.Canvas(holder, width=5, bg=C_BG_0, highlightthickness=0, bd=0)
        txt.pack(side="left", fill="both", expand=True)
        canvas_sb.pack(side="right", fill="y", padx=(6, 0))

        txt.tag_configure("h1", font=(theme.font, 14, "bold"), foreground=C_PRIMARY,
                          spacing1=10, spacing3=8)
        txt.tag_configure("h2", font=(theme.font, 12, "bold"), foreground=C_TEXT_0,
                          spacing1=14, spacing3=6)
        txt.tag_configure("body", font=(theme.font, 11), foreground=C_TEXT_1)
        txt.tag_configure("warn", font=(theme.font, 11), foreground=C_DANGER)

        for line in HELP_TEXT.strip("\n").split("\n"):
            s = line.rstrip()
            if not s:
                txt.insert("end", "\n", "body")
            elif s.startswith("═══") or s.startswith("───"):
                txt.insert("end", s + "\n", "body")
            elif re.match(r"^[一二三四五六七八九十]、", s) or s.endswith("· 使用说明"):
                txt.insert("end", s + "\n", "h1")
            elif re.match(r"^[①②③④⑤]|^Q：|^[a-z]\..*（", s):
                txt.insert("end", s + "\n", "h2" if s.startswith("Q：") else "body")
            elif s.startswith(("⚠️", "    ⚠️")):
                txt.insert("end", s + "\n", "warn")
            else:
                # "标题" 后面紧跟的说明行
                if re.match(r"^\S{2,6}$", s) or re.match(r"^[^\s]{2,12}$", s):
                    txt.insert("end", s + "\n", "h2")
                else:
                    txt.insert("end", s + "\n", "body")
        txt.configure(state="disabled")

        # 自绘滚动条
        def draw_sb(show=True):
            canvas_sb.delete("all")
            h = canvas_sb.winfo_height()
            if h < 20:
                return
            a, b = txt.yview()
            if b - a >= 0.999:
                return
            _rr(canvas_sb, 0, a * h, 5, b * h, 2.5,
                fill="#b9bec6" if show else "#d8dbe0", outline="")

        def wheel(e):
            txt.yview_scroll(-1 if e.delta > 0 else 1, "units")
            draw_sb()

        txt.bind("<MouseWheel>", wheel)
        canvas_sb.bind("<Button-1>", lambda e: (
            txt.yview_moveto(max(0, min(1, e.y / max(1, canvas_sb.winfo_height())))), draw_sb()))
        canvas_sb.bind("<B1-Motion>", lambda e: (
            txt.yview_moveto(max(0, min(1, e.y / max(1, canvas_sb.winfo_height())))), draw_sb()))
        txt.bind("<Configure>", lambda e: draw_sb())

        self.txt = txt
        self.bind("<Escape>", lambda e: self._close())
        self.protocol("WM_DELETE_WINDOW", self._close)
        try:
            self.grab_set()          # 模态
        except Exception:
            pass
        self.focus_force()

    def _copy(self):
        try:
            self.clipboard_clear()
            self.clipboard_append(HELP_TEXT)
            self.title("使用说明 — 已复制到剪贴板 ✓")
        except Exception:
            pass

    def _close(self):
        try:
            self.grab_release()
        except Exception:
            pass
        self.destroy()


# ==============================================================================
#  6. 入口
# ==============================================================================

def enable_dpi() -> None:
    if os.name != "nt":
        return
    try:
        import ctypes
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(1)  # type: ignore
        except Exception:
            ctypes.windll.user32.SetProcessDPIAware()  # type: ignore
    except Exception:
        pass


def main() -> int:
    enable_dpi()
    root_dir = Path(__file__).resolve().parent.parent
    root = tk.Tk()
    try:
        DeployToolApp(root, root_dir)
        root.mainloop()
        return 0
    except Exception:
        traceback.print_exc()
        messagebox.showerror(APP_TITLE, "启动失败：\n\n" + traceback.format_exc())
        return 1


if __name__ == "__main__":
    sys.exit(main())
