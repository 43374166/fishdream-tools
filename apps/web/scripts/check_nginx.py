"""nginx.conf 结构性自检（用完即删）。

本机没有 nginx（WSL 无发行版、无 Docker），跑不了 `nginx -t`。
这里做一个"廉价但有效"的静态检查，覆盖最容易把人搞挂的几类错误：

  1) 花括号不配对
  2) 指令末尾漏分号（只检查我们改过的那几类块级指令）
  3) 引用了不存在的变量（例如改了 map 名却忘了改 proxy_cache_bypass）
  4) 改完留下的旧变量名
  5) 危险配置：proxy_ignore_headers 里含 Set-Cookie

真正的语法校验仍然要在服务器上 `nginx -t` 做，这里只是把"必然出错"的情况挡在前面。
"""

import re
import sys
from pathlib import Path

# Windows 控制台默认 GBK：末尾的 emoji 会直接抛 UnicodeEncodeError，
# 把整次检查的结论吞掉。这里只替换无法编码的字符，不改输出编码。
try:
    sys.stdout.reconfigure(errors="replace")
except Exception:
    pass

p = Path(__file__).resolve().parent.parent / "nginx.conf"
src = p.read_text(encoding="utf-8")

ok = fail = 0


def check(label, cond, extra=""):
    global ok, fail
    if cond:
        ok += 1
        print(f"  [PASS] {label}" + (f"  {extra}" if extra else ""))
    else:
        fail += 1
        print(f"  [FAIL] {label}" + (f"  {extra}" if extra else ""))


# ---- 先剥掉注释和空行，避免注释里的括号/分号干扰判断 ----
lines = []
for ln in src.splitlines():
    stripped = ln.strip()
    if stripped.startswith("#"):
        continue
    lines.append(re.sub(r"\s+#.*$", "", ln))
code = "\n".join(lines)

print("=" * 72)
print("1) 括号配对")
print("=" * 72)
opens = code.count("{")
closes = code.count("}")
check("花括号数量相等", opens == closes, f"{{ = {opens}, }} = {closes}")

depth = 0
min_depth = 0
for ch in code:
    if ch == "{":
        depth += 1
    elif ch == "}":
        depth -= 1
        min_depth = min(min_depth, depth)
check("没有多余的右括号导致提前闭合", min_depth >= 0)
check("最终回到第 0 层", depth == 0)

print()
print("=" * 72)
print("2) map 变量定义与引用一致性")
print("=" * 72)
defined = set(re.findall(r"^\s*map\s+\S+\s+\$([A-Za-z0-9_]+)\s*\{", code, re.M))
# 注意用负向后顾 (?<!\$)：$api_skip_cache 里"api_skip_cache"是由 $ 引导的，
# 少了这个断言会把同一个变量名既算引用、又匹配出错位的名字。
# 两边都统一成"不带 $ 的裸名"再比较，否则永远不相等。
used = set(re.findall(r"(?<!\$)\$([A-Za-z0-9_]+)", code))
used = {u for u in used if u.startswith("api_")}
print(f"  已定义: {sorted('$' + d for d in defined)}")
print(f"  被引用: {sorted('$' + u for u in used)}")

undefined = used - defined
check("没有引用未定义的 $api_* 变量", not undefined,
      f"未定义: {sorted('$' + u for u in undefined)}")

# 旧变量名不应残留（改名后最容易忘的地方）
for old in ("$api_cache_bypass", "$api_no_cache_auth", "$api_no_cache_token",
            "$api_no_cache_xtoken", "$api_no_cache_cookie"):
    # api_cache_bypass 仍然应当存在，其余几个是已删除的中间变量
    if old == "$api_cache_bypass":
        continue
    check(f"旧变量 {old} 已清除", old not in code)

print()
print("=" * 72)
print("3) 缓存安全配置")
print("=" * 72)
ignore_lines = re.findall(r"proxy_ignore_headers\s+([^;]+);", code)
print(f"  proxy_ignore_headers: {ignore_lines}")
check("proxy_ignore_headers 里不含 Set-Cookie",
      all("Set-Cookie" not in x for x in ignore_lines))
check("proxy_ignore_headers 里不含 Cache-Control",
      all("Cache-Control" not in x for x in ignore_lines))

bypass_lines = re.findall(r"proxy_cache_bypass\s+([^;]+);", code)
no_cache_lines = re.findall(r"proxy_no_cache\s+([^;]+);", code)
print(f"  proxy_cache_bypass : {bypass_lines}")
print(f"  proxy_no_cache     : {no_cache_lines}")
# 数量不写死：跟着「用了 proxy_cache api_cache 的 location」走，
# 这样以后新增 API 反代时，漏配 bypass/no_cache 会当场 FAIL。
cached_locations = len(re.findall(r"^\s*proxy_cache\s+api_cache\s*;", code, re.M))
check(f"所有 proxy_cache_bypass 都用 $api_skip_cache（{len(bypass_lines)} 处 / 缓存 location {cached_locations} 处）",
      len(bypass_lines) == cached_locations and all("$api_skip_cache" in x for x in bypass_lines))
check(f"所有 proxy_no_cache 都用 $api_skip_cache（{len(no_cache_lines)} 处 / 缓存 location {cached_locations} 处）",
      len(no_cache_lines) == cached_locations and all("$api_skip_cache" in x for x in no_cache_lines))

# 白名单默认必须是"跳过"
m = re.search(r"map\s+\$request_uri\s+\$api_cache_bypass\s*\{(.*?)\}", code, re.S)
check("找到 $api_cache_bypass 的 map 定义", m is not None)
if m:
    body = m.group(1)
    check("白名单默认值是 1（跳过缓存）", re.search(r"default\s+1\s*;", body) is not None,
          body.strip().splitlines()[0].strip())

print()
print("=" * 72)
print("4) 关键指令以分号结尾")
print("=" * 72)
# nginx 允许一条指令跨多行，所以不能按行判断，要把整条指令（到分号为止）抠出来。
# 这也是之前误报 proxy_cache_path 的原因 —— 它本来就是 5 行的写法。
for directive in ("proxy_cache", "proxy_cache_valid", "proxy_cache_key",
                  "proxy_cache_lock", "proxy_pass", "ssl_certificate",
                  "ssl_certificate_key", "proxy_cache_path",
                  "proxy_cache_bypass", "proxy_no_cache", "proxy_ignore_headers"):
    occurrences = re.findall(rf"^\s*{directive}\b[^;]*;", code, re.M)
    count = len(re.findall(rf"^\s*{directive}\b", code, re.M))
    check(f"{directive} 语法完整（{count} 处）", len(occurrences) == count,
          f"完整 {len(occurrences)} / 出现 {count}")

print()
print("=" * 72)
print("5) map 块内部每行以分号结尾")
print("=" * 72)
# source 可能像 "$a$b" 这样带引号，所以用非贪婪匹配到 { 为止
for src_expr, mname, mbody in re.findall(
        r"map\s+(\S+)\s+(\$[A-Za-z0-9_]+)\s*\{(.*?)\}", code, re.S):
    bad = [s.strip() for s in mbody.splitlines() if s.strip() and not s.strip().endswith(";")]
    check(f"map {mname} 内部语句完整", not bad, "; ".join(bad))

print()
print("=" * 72)
print(f"结果：{ok} 通过 / {fail} 失败")
print("=" * 72)
print()
print("⚠️ 这不能替代服务器上的 nginx -t。改完务必：")
print("     scp nginx.conf root@<ip>:/usr/local/nginx/conf/nginx.conf")
print("     ssh root@<ip> 'nginx -t && nginx -s reload'")
raise SystemExit(1 if fail else 0)
