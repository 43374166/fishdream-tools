/**
 * spawnWorker.ts —— 让"切片 Worker"在【静态资源走 CDN 绝对地址】的部署下也能跑起来
 *
 * ===== 这个文件解决的真实故障（已线上复现，改之前务必读完）=====
 *
 * 生产环境把 build.base 设成了 OBS/CDN 的**绝对地址**，于是 Vite 打包出来的
 * 上传 chunk 里长这样：
 *
 *   new Worker(new URL('https://fishdream.obs.cn-north-4.myhuaweicloud.com/md2card/assets/worker-xxxx.js', import.meta.url), { type: 'module' })
 *
 * 页面在 https://fishdream.xyz，worker 脚本在 https://fishdream.obs.cn-north-4.myhuaweicloud.com
 * → **跨域**。而 HTML 标准对 Worker 构造器有硬约束：
 *
 *   「If this fails, throw a "SecurityError" DOMException.」
 *     —— 即 url 与入口脚本必须 **same origin**，连 CORS 头都救不了。
 *
 * 所以浏览器在**发起任何请求之前**就抛错，控制台只看到：
 *
 *   Uncaught (in promise) SecurityError: Failed to construct 'Worker':
 *     Script at 'https://fishdream.obs.cn-north-4.myhuaweicloud.com/md2card/assets/worker-xxxx.js'
 *     cannot be accessed from origin 'https://fishdream.xyz'.
 *
 * 注意：这个报错**只在大文件上传时出现**，因为小文件走不到切片分支，
 * 属于"看起来像偶发、其实是必现"的坑。
 *
 * ===== 解决办法：Blob 代理 worker =====
 *
 * Blob URL 继承**创建它的页面**的源，天然满足同源约束：
 *
 *   https://fishdream.xyz  ──new Worker(blob:https://fishdream.xyz/...)
 *          │
 *          └─ blob 内容：importScripts("https://…obs…/assets/worker-xxxx.js")
 *
 * …而 importScripts() 本身**允许跨域**（经典 worker 脚本不受同源限制），
 * 于是脚本照样从 CDN 拉，Worker 却在页面自己的源里跑起来。
 *
 * 这套做法与 build/plugin-monaco-workers.ts 处理 Monaco worker 的方式完全一致
 * （那边也是 worker 放在 CDN 上，靠 importScripts + Blob 规避同源限制），
 * 属于本工程已验证过的既定套路，不要改成 `new Worker(绝对URL)`。
 *
 * 两个前置条件（改配置时会被破坏，故写在这里）：
 *   1. vite.config.ts 里必须保持 `worker.format: 'iife'`：
 *      importScripts 只能加载**经典脚本**；一旦产出 ESM worker（含 import/export），
 *      importScripts 会直接抛 "SyntaxError: import declarations may only appear…"。
 *   2. 顶层不能出现 `await`（Vite 在 iife 格式下会直接报错，会立刻在构建期暴露）。
 *
 * ===== 关于"把 worker 放到自己服务器上"这个念头 =====
 *
 * 不必。worker 产物（约 9KB gzip 后更小）跟其它 JS 一样已经在 CDN 上，
 * 而且浏览器一旦加载过就长期命中强缓存；放到 1Mbps 的源站反而会让每次冷启动都占用
 * 服务器带宽，且要额外维护 nginx 路由与部署脚本。Blob 代理已经把"跨域"这个唯一的
 * 障碍解决了，不需要再搬家。
 *
 * ===== 兜底 =====
 *
 * 万一 blob 代理也被挡（例如页面设了 `script-src` CSP 且未放行 blob:，
 * 或 CDN 上的 worker 产物没同步上去），自动降级为 **主线程切片**：
 * 逻辑与 worker 完全相同（worker.ts 里同一份 run()），只是会占用主线程，
 * 慢一点，但保证"文件能传上去"，不再整单失败。
 */

export interface SpawnWorkerOptions {
  /** 切片 worker 脚本地址（构建后即 CDN 绝对地址），直接用 UPLOAD_WORKER_URL */
  url: string | URL;
  /** 是否输出降级日志 */
  debug?: boolean;
}

/** 引擎只依赖这几个成员，主线程兜底实现同一套接口即可无缝替换 */
export interface WorkerHandle {
  postMessage(message: unknown): void;
  terminate(): void;
  onmessage: ((e: MessageEvent<any>) => void) | null;
  onerror: ((e: unknown) => void) | null;
}

const warn = (message: string, err?: unknown) => {
  // eslint-disable-next-line no-console
  console.warn(`[upload-worker] ${message}`, err ?? '');
};

/**
 * 切片 worker 打完包后的脚本地址（构建后就是 CDN 绝对地址）。
 *
 * ⚠️⚠️ 这里的写法踩过两次坑，**不要去"优化"它**：
 *
 * 【1】必须用 `?worker&url` 这种"带 query 的字面量 import"。
 *
 *   裸写 `new URL('./worker.ts', import.meta.url)` 时，Vite 的 worker 插件
 *   （vite:worker-import-meta-url）只在「`new URL(...)` 直接作为 `new Worker(...)`
 *   的第一个参数」时才接管；单独写一行它不管，于是这行落到
 *   vite:asset-import-meta-url 手里被当成**普通静态资源**内联 ——
 *   而 .ts 的 MIME 是 video/mp2t，产物里会变成
 *     new URL("data:video/mp2t;base64,<worker.ts 的 TypeScript 源码>", import.meta.url)
 *   一个塞了 TS 源码的 data: URL，Worker 拿它只会失败且报错指不到这里。
 *
 * 【2】绝对不能写成 `new Worker(new URL('./worker.ts', import.meta.url))`。
 *
 *   构建后那个 URL 是**跨域**的 CDN 绝对地址，而 Worker 构造器要求同源，
 *   一构造就抛 SecurityError —— 这正是我们要修的那个 bug。
 *   曾经用它当"探针"取 scriptURL，结果是每次进页面都刷三条告警：
 *     [upload-worker] 切片 worker 脚本地址解析失败（将走主线程兜底）
 *     [upload-worker] 未取到 worker 脚本地址，直接使用主线程切片
 *     [upload-worker] 已降级为主线程切片（Worker 不可用）
 *   —— 不仅吵，还真的把功能降级掉了。现在只在**真正要切片时**才建 Worker。
 *
 * 顺带说明为什么不需要探针：`?worker&url` 由 Vite 在**构建期**就解析成字符串，
 * 运行时没有任何"探测"动作，URL 一定正确、一定存在（产物由本插件一起产出）。
 */
// 类型由 src/vite-env.d.ts 里的 `/// <reference types="vite/client" />` 提供
import uploadWorkerScriptUrl from './worker.ts?worker&url';

/** 切片 worker 的 CDN 绝对地址（构建期由 Vite 解析成字符串） */
export const UPLOAD_WORKER_URL: string = uploadWorkerScriptUrl;

/**
 * 方案 A：Blob 代理 + importScripts（默认路径）
 *
 * 完全不需要 CDN/OBS 配置 CORS —— 浏览器对 importScripts 的跨域请求不做
 * CORS 校验（这也是 Monaco worker 那套能work的原因）。
 *
 * ⚠️ 不要改成 `?worker&inline`：那样 Vite 会把 worker 打成内联脚本，
 *    虽然也能跑，但每次上传都要把脚本再解析一遍，且失去 CDN 强缓存。
 */
function createViaImportScripts(url: string | URL): WorkerHandle {
  const rawScriptUrl = String(url);
  // Blob Worker 的 importScripts 必须使用绝对地址；相对路径会以 blob: URL
  // 为基准解析而失败。生产环境虽然通常是 CDN 绝对地址，但同一份代码也会
  // 部署在独立域名/子路径下，这里统一补全为页面源上的绝对 URL。
  const scriptUrl = new URL(rawScriptUrl, window.location.href).href;
  // Vite dev 输出同源 ESM worker；生产构建输出 CDN 经典 worker，
  // 后者才需要 Blob + importScripts 代理来绕过跨域限制。
  const isModuleWorker = scriptUrl.includes('type=module');
  const blobUrl = isModuleWorker
    ? ''
    : URL.createObjectURL(
        new Blob([`importScripts(${JSON.stringify(scriptUrl)});\n`], {
          type: 'application/javascript',
        })
      );

  let worker: Worker;
  try {
    worker = isModuleWorker
      ? new Worker(new URL(scriptUrl, window.location.href), { type: 'module' })
      : new Worker(blobUrl);
  } catch (err) {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    throw err;
  }

  /** 已产出过分片吗？—— 用来区分"脚本没加载起来"和"切到一半才崩" */
  let produced = false;
  /** 传给引擎的原始文件（降级重跑时要用） */
  let firstMessage: unknown = null;

  const handle: WorkerHandle = {
    postMessage: (message) => {
      if (firstMessage === null) firstMessage = message;
      worker.postMessage(message);
    },
    terminate: () => {
      worker.terminate();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    },
    onmessage: null,
    onerror: null,
  };

  worker.onmessage = (e) => {
    produced = true;
    handle.onmessage?.(e);
  };

  worker.onerror = (e) => {
    worker.terminate();
    if (blobUrl) URL.revokeObjectURL(blobUrl);

    // 一个分片都没产出就挂了 ⇒ 脚本压根没加载起来（产物缺失 / CDN 拦截 / CSP），
    // 而不是切片逻辑出错。这种情况降级主线程还能救回来，别直接判任务失败。
    if (!produced && firstMessage !== null) {
      warn('worker 脚本未能加载，降级为主线程切片重试', e);
      const fallback = createViaMainThread({ url: scriptUrl, debug: true });
      // 就地替换：引擎持有的是这个对象，替换后 terminate() 也会作用到兜底实现上
      handle.postMessage = fallback.postMessage;
      handle.terminate = fallback.terminate;
      // 注意：不能把 handle.onmessage 覆盖成 fallback.onmessage（它是 null），
      // 否则下面的转发永远拿不到引擎注册的原始回调，上传会卡在“正在上传”。
      fallback.onmessage = (ev) => handle.onmessage?.(ev);
      fallback.onerror = (err) => handle.onerror?.(err);
      fallback.postMessage(firstMessage);
      return;
    }

    handle.onerror?.(e);
  };

  worker.onmessageerror = () => {
    worker.terminate();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    handle.onerror?.(new Error('worker messageerror'));
  };

  return handle;
}

/**
 * 方案 B：主线程兜底切片
 *
 * 动态 import worker.ts（它已是自包含模块，无外部依赖），在主线程跑同一份逻辑，
 * 通过同一个 postMessage 契约回传分片。慢，但不会让大文件上传直接失败。
 */
function createViaMainThread(options: SpawnWorkerOptions): WorkerHandle {
  let dead = false;
  /** 真实 worker 就绪前的消息先缓存（引擎创建后会立刻 postMessage 文件） */
  const pending: unknown[] = [];

  const handle: WorkerHandle = {
    postMessage(message) {
      if (dead) return;
      pending.push(message);
      void start();
    },
    terminate() {
      dead = true;
      pending.length = 0;
      handle.onmessage = null;
      handle.onerror = null;
    },
    onmessage: null,
    onerror: null,
  };

  let started = false;
  const start = async () => {
    if (started) return;
    started = true;

    try {
      const mod = await import('./worker');
      const run = mod.run;
      if (typeof run !== 'function') throw new Error('worker 模块未导出 run()');

      const post = (data: unknown) => {
        if (!dead) handle.onmessage?.({ data } as MessageEvent);
      };

      // 逐个消费缓存消息（引擎每个 worker 只会发一条）
      while (pending.length > 0 && !dead) {
        const message = pending.shift();
        await run(message as never, post);
      }
    } catch (err) {
      warn('主线程兜底切片启动失败', err);
      if (!dead) handle.onerror?.(err);
    }
  };

  if (options.debug) warn('已降级为主线程切片（Worker 不可用）');
  return handle;
}

/**
 * 创建切片 worker：优先 Blob 代理 worker，失败则降级主线程。
 *
 * 注意这里**故意只做"创建 + 握手"层面的判断**：Worker 构造是同步的，
 * 能不能用当场就知道，不需要等第一次消息往返。
 */
export function spawnUploadWorker(options: SpawnWorkerOptions): WorkerHandle {
  if (!options.url) {
    warn('未取到 worker 脚本地址，直接使用主线程切片');
    return createViaMainThread({ ...options, debug: true });
  }
  try {
    return createViaImportScripts(options.url);
  } catch (err) {
    warn('Blob 代理 Worker 创建失败，降级为主线程切片', err);
    return createViaMainThread({ ...options, debug: true });
  }
}
