#!/usr/bin/env node
/**
 * 一键部署：动静分离
 * ============================================================================
 *
 *   ┌─────────────────────────────┐
 *   │ 1. yarn build               │  产出 dist/
 *   └──────────────┬──────────────┘
 *                  │
 *        ┌─────────┴──────────┐
 *        ▼                    ▼
 *  dist/js/**  dist/css/**   dist/index.html     （只有一个文件走服务器）
 *  dist/img/** dist/fonts/**       │
 *        │                         │
 *        ▼                         ▼
 *  obsutil sync → OBS 桶      scp → 1M 服务器 Nginx 目录
 *  （再经 CDN 加速下发）        （gzip 后约 2KB）
 *
 * ============================================================================
 * 用法：
 *   node scripts/deploy.js                完整流程（构建 + 同步 OBS + 上传 index.html）
 *   node scripts/deploy.js --no-build     跳过构建（用现有 dist）
 *   node scripts/deploy.js --dry-run      只打印将要执行的命令，不做任何写操作
 *   node scripts/deploy.js --prune        同步时删除 OBS 上已不存在的旧文件
 *                                         ⚠️ 不建议常用：旧 index.html 可能还在用户/CDN 缓存里，
 *                                            删掉旧 JS 会让那部分用户白屏
 *   node scripts/deploy.js --yes          跳过交互确认（CI 用）
 *   node scripts/deploy.js --skip-obs     只上传 index.html
 *   node scripts/deploy.js --skip-html    只同步 OBS 静态资源
 *   node scripts/deploy.js --build-only   只构建（build.cmd --no-deploy 走这条）
 *
 * 说明：构建这一步**不经过 yarn / npm**（见 doBuild 的注释）——
 * Windows 上它们是 .cmd 包装器，`spawn` 会 ENOENT，
 * 而 Node 18.20.2+ 加固后又禁止不带 shell 直接 spawn .cmd（EINVAL）。
 * 这里直接读 package.json 的 scripts.build 并用 node 执行。
 *
 * 前置要求：
 *   1) 安装 obsutil 并加入 PATH，且已配置桶的 AK/SK：
 *        obsutil config -i=<AK> -k=<SK> -e=obs.cn-north-4.myhuaweicloud.com
 *      （AK/SK 就是 fish-dream-go/.env 里的 OBS_ACCESS_KEY_ID / OBS_SECRET_KEY）
 *      也可以不落盘，改用环境变量 OBS_ACCESS_KEY_ID / OBS_SECRET_KEY
 *   2) 本机 ssh / scp 可用，且已与服务器配好免密登录（见文件末尾提示）
 *
 * 配置来源：dist/deploy-meta.json（构建时由 build/plugin-deploy-meta.ts 生成）
 *           → 保证部署脚本读到的 CDN 地址与 index.html 里实际写入的完全一致。
 */

import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { existsSync, readdirSync, statSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const distDir = join(projectRoot, 'dist');
const metaPath = join(distDir, 'deploy-meta.json');

// ============================== 参数解析 ==============================
const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const opts = {
  build: !has('--no-build'),
  dryRun: has('--dry-run'),
  prune: has('--prune'),
  yes: has('--yes'),
  skipObs: has('--skip-obs'),
  skipHtml: has('--skip-html'),
  checkCdn: has('--check-cdn'),
  /** 只构建（供 build.cmd --no-deploy 复用同一套构建逻辑，避免两处实现漂移） */
  buildOnly: has('--no-deploy-build-only') || has('--build-only'),
};

// ============================== 输出工具 ==============================
const C = {
  reset: '\x1b[0m',
  green: '\x1b[92m',
  yellow: '\x1b[93m',
  red: '\x1b[91m',
  cyan: '\x1b[96m',
  dim: '\x1b[2m',
};
const log = {
  title: (m) => console.log(`\n${C.cyan}${m}${C.reset}`),
  step: (n, msg) => console.log(`\n${C.cyan}[${n}] ${msg}${C.reset}`),
  ok: (msg) => console.log(`${C.green}    ✔ ${msg}${C.reset}`),
  warn: (msg) => console.log(`${C.yellow}    ⚠ ${msg}${C.reset}`),
  err: (msg) => console.log(`${C.red}    ✘ ${msg}${C.reset}`),
  info: (msg) => console.log(`${C.dim}      ${msg}${C.reset}`),
};

function die(msg, hint) {
  log.err(msg);
  if (hint) log.info(hint);
  process.exit(1);
}

// ============================== 命令执行 ==============================

/**
 * 解析出可被 spawn 的绝对路径（Windows 专用）。
 *
 * ⚠️ 坑 1：`yarn` / `npm` 在本机是 `yarn.cmd`（批处理），不是 `.exe`。
 * ⚠️ 坑 2：`where yarn` 会返回**多行**，第一行是无扩展名的 POSIX sh 脚本
 *          （`E:\nodejs\yarn`），Windows 根本执行不了：
 *
 *              E:\nodejs\yarn        ← 不能 spawn
 *              E:\nodejs\yarn.cmd    ← 这个才行
 *
 *          所以不能只取第一行，要优先挑 .cmd / .exe / .bat。
 *
 * ⚠️ 坑 3（最关键，Node 18.20.2 / 20.12.2 / 21.7.3 之后）：
 *          Node 为修复 CVE-2024-27980 做了加固 ——
 *          **在 Windows 上 spawn 一个 .cmd / .bat 时如果不带 `shell: true`，
 *          直接抛 `EINVAL`**（以前是能跑的）。
 *          也就是说，"解析出 yarn.cmd 再 shell:false 执行"这条路已经被 Node 封死了。
 *
 * 所以本项目的策略是：**工具类命令（obsutil / ssh / scp，都是 .exe）用
 * shell:false 直接跑**（参数原样传递，最安全）；
 * 而**需要跑 .cmd 包装器的场景（构建）干脆不用 yarn/npm** —— 见 doBuild()，
 * 它直接读 package.json 的 build 脚本、自己补全 node 路径并用 node 执行，
 * 从而完全不经过任何 .cmd。
 *
 * 解析结果缓存，避免重复调用 where。
 */
const resolvedCommands = new Map();

/** Windows 上可被 CreateProcess 直接执行、且无需 shell 的后缀 */
const WIN_EXEC_EXTS = ['.exe', '.com'];

function resolveCommand(command) {
  if (process.platform !== 'win32') return command;
  if (resolvedCommands.has(command)) return resolvedCommands.get(command);

  const tryWhere = (name) => {
    try {
      const out = execFileSync('where', [name], {
        stdio: ['ignore', 'pipe', 'ignore'],
        encoding: 'utf8',
      });
      return out
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
    } catch {
      return [];
    }
  };

  let resolved = command;

  // obsutil 是绿色单文件 exe，通常不在 PATH —— 用专门的查找逻辑
  if (command === 'obsutil') {
    const found = findObsutil();
    resolved = found || command;
    resolvedCommands.set(command, resolved);
    return resolved;
  }

  // 优先 .exe / .com（可 shell:false 直接执行）
  for (const ext of WIN_EXEC_EXTS) {
    const hits = tryWhere(command + ext);
    if (hits.length > 0) {
      resolved = hits[0];
      break;
    }
  }

  // 兜底：where 自己解析，从中挑一个 .exe/.com；再不行就取第一个
  if (resolved === command) {
    const hits = tryWhere(command);
    const preferred = hits.find((h) =>
      WIN_EXEC_EXTS.some((ext) => h.toLowerCase().endsWith(ext)),
    );
    resolved = preferred || hits[0] || command;
  }

  resolvedCommands.set(command, resolved);
  return resolved;
}

/** 该路径是否是 Windows 批处理（.cmd/.bat）—— 这类文件在 Node 下必须走 shell */
const isWindowsBatch = (p) => /\.(cmd|bat)$/i.test(p);

/**
 * 执行一个外部命令。
 *
 * stdio: 'inherit' —— 子进程输出直接接到当前终端。
 * 不用 pipe 捕获：某些受限环境下管道会失败（EPERM），
 * 而且 obsutil / scp 的进度本来就应该实时可见。
 *
 * shell 策略：
 *   · .exe（node / obsutil / ssh / scp）→ shell:false，参数原样传递，无注入风险；
 *   · .cmd / .bat（只有当某个调用方显式传了这类命令时才会走到）
 *     → 必须 shell:true，这是 Node 修复 CVE-2024-27980 后的硬性要求。
 *     此时参数由 Node 自行加引号，所以**不要**在参数里塞 cmd 元字符。
 */
function run(command, args, { cwd = projectRoot, allowFail = false } = {}) {
  const exe = resolveCommand(command);
  const useShell = process.platform === 'win32' && isWindowsBatch(exe);

  log.info(`$ ${[exe, ...args].join(' ')}`);
  if (opts.dryRun) return Promise.resolve(0);

  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { cwd, stdio: 'inherit', shell: useShell });
    child.on('error', (err) =>
      allowFail
        ? resolve(1)
        : reject(
            new Error(
              `${command} 启动失败: ${err.message}` +
                `\n       （已解析为: ${exe}）请确认它已安装且在 PATH 中。` +
                (/EINVAL/i.test(err.code || '')
                  ? '\n       EINVAL 通常意味着试图在 Windows 上不带 shell 启动 .cmd/.bat。'
                  : ''),
            ),
          ),
    );
    child.on('close', (code) => {
      if (code === 0 || allowFail) return resolve(code ?? 1);
      reject(new Error(`命令失败（退出码 ${code}）: ${exe} ${args.join(' ')}`));
    });
  });
}

/**
 * 查找 obsutil 的真正路径（不在 PATH 里也能找到）。
 *
 * 为什么需要它：obsutil 不是"装了就在 PATH 里"的常规工具 ——
 * 它是 17MB 的绿色单文件 exe，官方让你解压完自己想办法。
 * 大多数人解压到 Downloads 就放着了，既不在 PATH、也随时会被清理。
 * 与其强迫每个开发者去配系统 PATH（要管理员权限，换机器/换用户就失效），
 * 不如按优先级自己找：
 *
 *   1) PATH 里能找到 —— 说明用户自己配好了，尊重它；
 *   2) 本项目约定的 `tools/obsutil/` —— 把 exe 丢进去就能用（推荐，已在 .gitignore）；
 *   3) `~/obsutil/`、`~/Downloads/obsutil/` 等常见位置；
 *   4) 官方 zip 解压目录 Downloads/obsutil_windows_amd64/obsutil_windows_amd64_<版本>/。
 *
 * 返回可直接 spawn 的路径；找不到返回 null。
 */
function findObsutil() {
  // 1) PATH（where / which）
  try {
    execFileSync(process.platform === 'win32' ? 'where' : 'which', ['obsutil'], {
      stdio: 'ignore',
    });
    return 'obsutil';
  } catch {
    /* 不在 PATH，继续找 */
  }

  const names = process.platform === 'win32' ? ['obsutil.exe', 'obsutil'] : ['obsutil'];
  const candidates = names.map((n) => join(projectRoot, 'tools', 'obsutil', n));

  const home = process.env.USERPROFILE || process.env.HOME || '';
  if (home) {
    for (const name of names) {
      candidates.push(join(home, 'obsutil', name));
      candidates.push(join(home, 'Downloads', 'obsutil', name));
    }
    // 官方 zip 解压后形如：
    //   Downloads/obsutil_windows_amd64/obsutil_windows_amd64_5.8.3/obsutil.exe
    try {
      const dl = join(home, 'Downloads');
      if (existsSync(dl)) {
        for (const entry of readdirSync(dl)) {
          if (!/^obsutil/i.test(entry)) continue;
          const inner = join(dl, entry);
          if (!statSync(inner).isDirectory()) continue;
          for (const sub of readdirSync(inner)) {
            for (const name of names) candidates.push(join(inner, sub, name));
          }
        }
      }
    } catch {
      /* 读目录失败无所谓，继续用其它候选 */
    }
  }

  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return null;
}

/**
 * 命令是否可用。
 * obsutil 走 findObsutil（支持项目内 tools/ 目录），其余走 PATH。
 */
function commandExists(command) {
  if (command === 'obsutil') return findObsutil() !== null;

  const probe = process.platform === 'win32' ? 'where' : 'which';
  try {
    execFileSync(probe, [command], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function confirm(question) {
  if (opts.yes || opts.dryRun) return true;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((res) => rl.question(`${question} [y/N] `, res));
  rl.close();
  return /^y(es)?$/i.test(answer.trim());
}

// ============================== 体积报告 ==============================
function human(bytes) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)}MB`;
}

function dirSize(dir) {
  let total = 0;
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else total += statSync(p).size;
    }
  };
  if (existsSync(dir)) walk(dir);
  return total;
}

function reportBundle() {
  const indexPath = join(distDir, 'index.html');
  console.log(`\n${C.cyan}    📦 产物概览${C.reset}`);
  if (existsSync(indexPath)) {
    console.log(
      `       index.html (走 1Mbps 服务器) ... ${human(statSync(indexPath).size)}  ` +
        `${C.dim}← 唯一从服务器下载的文件${C.reset}`,
    );
  }
  console.log(`       js/   (走 CDN) .............. ${human(dirSize(join(distDir, 'js')))}`);
  console.log(`       css/  (走 CDN) .............. ${human(dirSize(join(distDir, 'css')))}`);
  console.log(`       dist/ 总计 .................. ${human(dirSize(distDir))}`);
}

// ============================== 读取部署元信息 ==============================
// 旧云服务器已停用。dist 里可能是旧构建产物，读出来后统一纠正默认主机，
// 避免命令行部署到 1.94.246.32 那台已经下线的机器。
const DEFAULT_SERVER_HOST = '192.168.1.36';
const LEGACY_SERVER_HOST = '1.94.246.32';
const DEFAULT_SERVER_HTML_ROOT = '/opt/fishdream/admin';
const LEGACY_SERVER_HTML_ROOT = '/usr/share/nginx/html';

function loadMeta() {
  if (!existsSync(metaPath)) {
    die(
      'dist/deploy-meta.json 不存在',
      '它由构建过程生成。请先执行 yarn build（或去掉 --no-build 参数）。',
    );
  }
  try {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
    if (!meta.serverHost || meta.serverHost === LEGACY_SERVER_HOST) {
      meta.serverHost = DEFAULT_SERVER_HOST;
    }
    if (
      !meta.serverHtmlRoot ||
      meta.serverHtmlRoot === LEGACY_SERVER_HTML_ROOT
    ) {
      meta.serverHtmlRoot = DEFAULT_SERVER_HTML_ROOT;
    }
    return meta;
  } catch (err) {
    die(`解析 dist/deploy-meta.json 失败：${err.message}`, '尝试重新构建。');
  }
}

// ============================== 前置检查 ==============================
function preflight(meta) {
  log.step('0/5', '前置检查');

  if (!existsSync(distDir) && !opts.build) {
    die('dist 目录不存在', '先执行 yarn build，或去掉 --no-build');
  }

  // ⚠️ 最关键的一道闸门：CDN 域名没配好就上线 = 全站白屏
  if (meta.cdnIsPlaceholder) {
    log.err(`CDN_BASE 仍是占位/未绑定 CDN 的地址：${meta.cdnBase}`);
    log.info('index.html 里的 JS/CSS 地址就是这个值，如果它不可访问，用户会看到白屏。');
    log.info('请修改 src/common/deployConfig.ts 的 CDN_BASE 为真实 CDN 域名');
    log.info('（例如 https://cdn.fishdream.xyz/），并确认 CDN 回源指向 OBS 桶后重新构建。');
    if (!opts.yes) {
      log.warn('已中止。若确认该地址可用，请加 --yes 重跑。');
      process.exit(1);
    }
    log.warn('--yes 已指定，继续执行。请自行确认该地址真的可访问！');
  } else {
    log.ok(`CDN_BASE = ${meta.cdnBase}`);
  }

  if (!opts.skipObs && !commandExists('obsutil')) {
    // --dry-run 的用途就是"先看看会执行什么"，不该因为工具没装就跑不下去。
    // 只提示，不中止；真正执行时（非 dry-run）才硬性拦截。
    if (opts.dryRun) {
      log.warn('PATH 中找不到 obsutil（dry-run 下只提示，不中止）');
      log.info('安装：https://support.huaweicloud.com/utiltg-obs/obs_11_0003.html');
      log.info(`配置：obsutil config -i=<AK> -k=<SK> -e=${meta.obsEndpoint}`);
    } else {
      die(
        'PATH 中找不到 obsutil',
        '下载：https://support.huaweicloud.com/utiltg-obs/obs_11_0003.html\n' +
          '      配置：obsutil config -i=<AK> -k=<SK> -e=' + meta.obsEndpoint,
      );
    }
  }

  if (!opts.skipHtml && !commandExists('ssh')) {
    if (opts.dryRun) {
      log.warn('PATH 中找不到 ssh（dry-run 下只提示，不中止）');
    } else {
      die('PATH 中找不到 ssh', 'Windows 请安装"OpenSSH 客户端"可选功能');
    }
  }

  log.ok('检查通过');
}

/**
 * 校验 CDN 域名真的可达（--check-cdn）。
 *
 * 为什么值得单独做一步：整个动静分离方案有个前置假设 ——
 * index.html 里写的 CDN 地址必须真的能取到资源。
 * 一旦这个假设不成立（CDN 没绑好 / 备案没过 / CNAME 没生效），
 * 上线后用户看到的是**完全白屏**，而且从服务器侧完全看不出异常
 * （服务器上的 index.html 是正常的，只是它指向了一个死地址）。
 *
 * 用主站根路径做探测：先记下它的状态码，再取一个必然不存在的随机路径，
 * 如果两者状态码不同，说明 CDN 确实在正常响应（而不是一个泛域名兜底服务器）。
 */
async function checkCdnReachable(meta) {
  if (!opts.checkCdn) {
    log.step('0.5/5', 'CDN 可达性探测（跳过，加 --check-cdn 可启用）');
    log.info(`当前 CDN 地址：${meta.cdnBase}`);
    log.info('上线后请务必手动确认：浏览器 Network 面板里 JS/CSS 全部 200 且来自该域名');
    return;
  }

  log.step('0.5/5', `CDN 可达性探测: ${meta.cdnBase}`);
  if (opts.dryRun) return;

  const probe = async (url) => {
    try {
      const res = await fetch(url, { method: 'GET', redirect: 'manual' });
      return res.status;
    } catch (err) {
      return { error: err.message };
    }
  };

  const rootStatus = await probe(meta.cdnBase);
  const bogusStatus = await probe(`${meta.cdnBase}__probe_${Date.now()}.js`);

  if (typeof rootStatus !== 'number') {
    die(
      `CDN 域名不可达：${rootStatus.error}`,
      '请确认 CDN 加速域名已绑定并生效（DNS CNAME 是否已解析）。',
    );
  }

  log.ok(`CDN 根路径响应 HTTP ${rootStatus}（不存在的路径响应 HTTP ${bogusStatus}）`);
  if (rootStatus === bogusStatus) {
    log.warn('根路径与随机路径返回相同状态码，可能是泛解析/兜底页面，请人工确认');
  }
  log.info('注意：这一步只证明域名活着，实际资源是否存在要等 OBS 同步完成后再验证。');
}

// ============================== 1. 构建 ==============================
/**
 * 执行 package.json 里的 build 脚本。
 *
 * ⚠️ 为什么不用 `run('yarn', ['build'])`：
 *   1) Windows 上 yarn 是 `yarn.cmd`，`spawn('yarn', …, {shell:false})` 会
 *      `ENOENT`（找不到 .cmd 包装器）；
 *   2) 就算用 `where` 解析出 `yarn.cmd`，Node 18.20.2+/20.12.2+/21.7.3+ 为修复
 *      CVE-2024-27980 做了加固：**不带 shell 直接 spawn .cmd/.bat 会抛 EINVAL**；
 *   3) 换成 `shell:true` 跑 yarn 又要让参数过一遍 cmd 解析器，平白引入
 *      引号/元字符的坑，而且构建命令本来是固定的，没必要绕包管理器。
 *
 * 所以直接读 package.json 的 `scripts.build`，把其中的 `node` 解析成绝对路径
 * （scripts.build 里写的 `./node_modules/vite/bin/vite.js` 是相对路径，
 *  必须用 <项目根>/ 拼成绝对路径），然后用 **node 本身**（是 .exe）
 * 以 shell:false 执行。整条链路不经过任何 .cmd。
 *
 * 好处还有个副作用：少了 yarn 一层转发，报错更直接、启动更快。
 */
async function doBuild() {
  if (!opts.build) {
    log.step('1/5', '跳过构建（--no-build）');
    return;
  }

  log.step('1/5', '构建（执行 package.json 的 build 脚本）');

  let buildScript;
  try {
    const pkg = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf8'));
    buildScript = pkg?.scripts?.build;
  } catch (err) {
    die(`读取 package.json 失败：${err.message}`);
  }
  if (!buildScript) {
    die('package.json 里没有 build 脚本', '请检查 package.json 的 scripts.build');
  }

  // 把脚本里以相对路径出现的 node_modules/... 之类的入口补成绝对路径。
  // scripts.build = "node --max-old-space-size=4096 ./node_modules/vite/bin/vite.js build --mode prod"
  const tokens = buildScript.trim().split(/\s+/);
  const args = tokens.map((tok, i) => {
    if (i === 0) return tok; // 第一个 token 是 node，交给 resolveCommand 解析
    if (/^\.\//.test(tok) || /^\.\.\//.test(tok)) {
      return join(projectRoot, tok.replace(/^\.\//, ''));
    }
    return tok;
  });

  log.info(`（来自 package.json: "${buildScript}"）`);
  await run(args[0], args.slice(1));
  log.ok('构建完成');
}

// ============================== 2. 同步 OBS ==============================
async function syncObs(meta) {
  if (opts.skipObs) {
    log.step('2/5', '跳过 OBS 同步（--skip-obs）');
    return;
  }

  const remote = `obs://${meta.obsBucket}/${meta.assetPrefix}/`;
  log.step('2/5', `同步静态资源到 ${remote}`);

  // 本地 dist/  ->  远端 md2card/
  // 排除 index.html：它必须走服务器，不能进 CDN（否则用户永远拿不到新入口）
  //
  // ⚠️ 参数来自 `obsutil help sync`（v5.8.3）实测，别凭印象加：
  //    · sync **没有** -f / -force（那是 cp 的参数），带了会报
  //      "flag provided but not defined: -f" 并以退出码 3 失败；
  //    · sync **没有** -delete —— 详见下面 pruneObs 的实现说明；
  //    · -meta 格式是 key:value[#key:value]，值里可以带空格和逗号
  //      （已实测：对象返回 `Cache-Control: public, max-age=31536000, immutable`）。
  const args = [
    'sync',
    distDir,
    remote,
    '-exclude=index.html',
    '-exclude=deploy-meta.json',
    '-exclude=*.tar.gz',
    // 文件名带 contenthash → 内容永不变化 → 可以永久强缓存。
    // 这一个参数就能让老用户第二次访问"一个字节都不用下"。
    '-meta=Cache-Control:public, max-age=31536000, immutable',
    '-j=8',
    '-p=4',
  ];

  await run('obsutil', args);
  log.ok('OBS 同步完成（CDN 会自动回源拉取新文件）');

  if (opts.prune) {
    await pruneObs(meta, remote);
  } else {
    log.info('保留 OBS 上的旧文件（默认更安全，对已缓存的旧 index.html 友好）');
    log.info('需要清理时用 --prune（见下方说明）');
  }
}

/**
 * 删除 OBS 上本地已经不存在的旧产物。
 *
 * ⚠️ 为什么不用 `sync -delete`：obsutil v5.8.3 的 sync **根本没有这个参数**
 * （帮助里只有 -dryRun/-j/-p/-meta/-exclude/-include/-at/-mf/... ，
 *  带了 -delete 会报 "flag provided but not defined"）。
 *   所以这里自己实现：列远端 → 与本地文件集对比 → 用 rm 删掉多余的。
 *
 * ⚠️ 再说一次：跨版本删除是**危险**的。
 *    旧 index.html 可能还在用户浏览器或 CDN 缓存里，它引用的是旧 JS 文件名；
 *    删掉那些文件会让这批用户白屏。所以默认关闭，只有显式 --prune 才做。
 */
async function pruneObs(meta, remote) {
  log.warn('--prune 已开启：OBS 上本地不存在的旧文件将被删除');
  log.warn('若旧 index.html 还在用户或 CDN 缓存里，那些用户会白屏，请谨慎');

  if (opts.dryRun) {
    log.info('（dry-run：跳过实际列举与删除）');
    return;
  }

  // 1) 收集本地文件相对路径（跳过被 exclude 的那几个）
  const localFiles = new Set();
  const walk = (dir, prefix = '') => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(join(dir, entry.name), rel);
      } else {
        if (rel === 'index.html' || rel === 'deploy-meta.json') continue;
        if (rel.endsWith('.tar.gz')) continue;
        localFiles.add(rel);
      }
    }
  };
  walk(distDir);

  // 2) 列出远端对象。用 -s（brief）让输出更稳定；失败就放弃 prune（不阻断部署）
  const prefix = `${meta.assetPrefix}/`;
  let listingOut = '';
  try {
    listingOut = execFileSync(
      resolveCommand('obsutil'),
      ['ls', `obs://${meta.obsBucket}/${prefix}`, '-s'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 },
    );
  } catch (err) {
    log.warn(`列举远端对象失败，跳过清理：${err.message}`);
    return;
  }

  // 解析 `obs://bucket/key` 形式的行
  const remoteKeys = [];
  for (const line of listingOut.split(/\r?\n/)) {
    const m = line.match(new RegExp(`obs://${meta.obsBucket}/(.+?)\\s*$`));
    if (!m) continue;
    const key = m[1].trim();
    if (!key || key.endsWith('/')) continue;
    if (!key.startsWith(prefix)) continue;
    remoteKeys.push(key.slice(prefix.length));
  }

  const stale = remoteKeys.filter((k) => !localFiles.has(k));
  if (stale.length === 0) {
    log.ok('远端没有需要清理的旧文件');
    return;
  }

  log.warn(`发现 ${stale.length} 个旧文件，准备删除（本地 ${localFiles.size} 个 / 远端 ${remoteKeys.length} 个）`);
  stale.slice(0, 10).forEach((k) => log.info(`  · ${prefix}${k}`));
  if (stale.length > 10) log.info(`  ... 其余 ${stale.length - 10} 个`);

  if (!opts.yes) {
    const ok = await confirm(`确认删除以上 ${stale.length} 个远端旧文件？`);
    if (!ok) {
      log.warn('已跳过清理，其余部署结果不受影响');
      return;
    }
  }

  // obsutil rm 一次最多 1000 个，分批
  for (let i = 0; i < stale.length; i += 500) {
    const batch = stale.slice(i, i + 500).map((k) => `obs://${meta.obsBucket}/${prefix}${k}`);
    await run('obsutil', ['rm', ...batch, '-f'], { allowFail: true });
  }
  log.ok('旧文件清理完成');
}

// ============================== 3. 上传 index.html ==============================
async function uploadIndexHtml(meta) {
  if (opts.skipHtml) {
    log.step('3/5', '跳过 index.html 上传（--skip-html）');
    return;
  }

  const indexPath = join(distDir, 'index.html');
  if (!existsSync(indexPath)) die('dist/index.html 不存在，无法上传');

  const target = `${meta.serverUser}@${meta.serverHost}:${meta.serverHtmlRoot}/index.html`;
  log.step('3/5', `上传 index.html → ${target}`);

  /**
   * ⚠️ 端口参数大小写不一样，两个命令各用各的：
   *   ssh -p 22   → 端口
   *   scp -P 22   → 端口
   * 把 ssh 的 `-p 22` 直接塞给 scp，scp 会当成"保留时间戳"(-p)，
   * 然后把 `22` 当作要复制的本地文件，报：
   *   scp.exe: stat local "22": No such file or directory   (退出码 255)
   * 之前共用一个数组就是踩了这个坑，index.html 传不上去。
   */
  const sshBase = [
    '-p', String(meta.serverPort),
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ConnectTimeout=10',
  ];
  const scpBase = [
    '-P', String(meta.serverPort),
    '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ConnectTimeout=10',
  ];

  // 确保远端目录存在（首次部署 / 换机器）
  await run(
    'ssh',
    [...sshBase, `${meta.serverUser}@${meta.serverHost}`, `mkdir -p ${meta.serverHtmlRoot}`],
    { allowFail: true },
  );

  await run('scp', [...scpBase, indexPath, target]);

  log.ok(`index.html 上传完成（${human(statSync(indexPath).size)}）`);
  log.info('建议核对一次线上响应头：');
  log.info('  curl -sI https://photography.fishdream.xyz:10443/ | findstr /i "cache-control content-length"');
}

// ============================== 4. CDN 缓存 ==============================
async function refreshCdn() {
  log.step('4/5', 'CDN 缓存刷新');
  log.info('静态资源文件名带 contenthash：内容变了文件名就变了 → 无需刷新缓存。');
  log.info('index.html 不在 CDN 上（在本机 Nginx）→ 也不需要刷。');
  log.info('例外：若 CDN 规则里缓存了根路径 / 或配置了"忽略参数缓存"，请手动刷新：');
  log.info('  华为云 CDN 控制台 → 缓存刷新 → 输入 https://你的CDN域名/ → 提交');
  log.ok('默认策略下无需操作');
}

// ============================== 5. 检查清单 ==============================
function printChecklist(meta) {
  log.step('5/5', '部署完成 —— 上线检查清单');
  const bucket = meta.obsBucket;

  console.log(
    [
      '',
      `${C.yellow}  【安全 / 防刷】华为云 OBS 控制台${C.reset}`,
      '    □ 桶 ACL：公共读、私有写（对象可匿名读，写入必须鉴权）',
      `        桶级：obsutil chattri obs://${bucket} -acl=public-read`,
      `        对象级：obsutil chattri obs://${bucket}/${meta.assetPrefix} -r -f -acl=public-read`,
      '        （桶级设为 public-read 后对象级通常无需再设；仅当桶策略收紧了才需要）',
      '    □ 桶策略：拒绝非预期来源的写操作',
      '',
      '    □ Referer 防盗链（防流量盗刷最关键的一步）：',
      '        OBS 控制台 → 桶 → 数据安全 → 防盗链 → 白名单：',
      '          *.fishdream.xyz     fishdream.xyz     localhost',
      '        务必勾选"允许空 Referer"，否则用户直接输网址/从收藏夹打开会被拦',
      '        命中防盗链返回 403',
      '    □ CDN 侧再配一层 Referer 防盗链 + IP 黑名单（双保险）',
      '    □ 开启 CDN 访问日志，并配置流量/带宽告警',
      '    □ 计费方式确认为 CDN 流量计费（而非回源流量），并设置用量封顶',
      '',
      `${C.yellow}  【性能】华为云 CDN 控制台${C.reset}`,
      '    □ 智能压缩：开启 Gzip + Brotli（JS/CSS 再省 15~20%）',
      '    □ 缓存规则：',
      '        /*.js  /*.css  /img/*  /fonts/*  /monacoeditorwork/*  → 365 天',
      '        /index.html（若存在）                                 → 0 秒不缓存',
      '    □ 开启 HTTP/2、TLS 1.3；回源地址指向 OBS 桶域名',
      '    □ CORS：CDN 需返回 Access-Control-Allow-Origin',
      '        （ES module 跨域加载必需，缺了会整站白屏且只报 CORS 错）',
      '',
      `${C.yellow}  【服务器】${C.reset}`,
      '    □ 上传新 nginx.conf 后先校验再热加载：',
      '        nginx -t && nginx -s reload',
      '    □ 建好代理缓存目录（否则 nginx 起不来）：',
      '        mkdir -p /usr/local/nginx/cache/proxy',
      '    □ 清理服务器上的旧静态文件（JS/CSS 已全在 CDN，留着只占磁盘）：',
      `        ls ${meta.serverHtmlRoot}   # 应只剩 index.html 等入口文件`,
      '',
      `${C.yellow}  【验证】${C.reset}`,
      '    □ 强刷 https://photography.fishdream.xyz:10443/，确认 Network 里 JS/CSS 全部来自 CDN 域名',
      '    □ 直接访问 https://photography.fishdream.xyz:10443/system/user 并刷新，确认不是 404',
      '    □ 首次访问总下载量 ≈ index.html + 首屏 JS/CSS（约 640KB gzip）',
      '    □ 二次访问（强缓存命中）≈ 2KB（只有 index.html）',
      '',
    ].join('\n'),
  );
}

// ============================== 主流程 ==============================
async function main() {
  console.log(`${C.cyan}==========================================${C.reset}`);
  console.log(`${C.cyan}   动静分离一键部署 (OBS + CDN + 1M 服务器)${C.reset}`);
  console.log(`${C.cyan}==========================================${C.reset}`);
  if (opts.dryRun) log.warn('DRY-RUN 模式：只打印命令，不执行任何写操作');

  // 先构建（构建会重新生成 deploy-meta.json），再读取元信息
  await doBuild();

  // build.cmd --no-deploy 复用的路径：构建完就结束，不碰 OBS / 服务器
  if (opts.buildOnly) {
    reportBundle();
    log.ok('只构建模式：产物已就绪，未上传任何文件');
    return;
  }

  const meta = loadMeta();
  preflight(meta);
  await checkCdnReachable(meta);
  reportBundle();

  if (!opts.dryRun) {
    const ok = await confirm(
      `\n即将执行：\n` +
        `  ① obsutil sync  dist/  →  obs://${meta.obsBucket}/${meta.assetPrefix}/` +
        (opts.prune ? '（⚠️ 会删除旧文件）' : '') +
        `\n  ② scp  dist/index.html  →  ${meta.serverUser}@${meta.serverHost}:${meta.serverHtmlRoot}/` +
        `\n\n继续？`,
    );
    if (!ok) {
      console.log(`\n${C.yellow}已取消，未做任何改动。${C.reset}\n`);
      process.exit(0);
    }
  }

  await syncObs(meta);
  await uploadIndexHtml(meta);
  await refreshCdn();
  printChecklist(meta);

  console.log(`${C.green}==========================================${C.reset}`);
  console.log(`${C.green}   部署完成 🎉${C.reset}`);
  console.log(`${C.green}==========================================${C.reset}\n`);
}

main().catch((err) => {
  console.error(`\n${C.red}部署失败：${err.message}${C.reset}\n`);
  process.exit(1);
});
