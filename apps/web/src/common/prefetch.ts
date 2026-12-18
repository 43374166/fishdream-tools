import routeChunkUrls from 'virtual:route-chunks';

/**
 * 路由空闲预取（Vite 里对应 webpack 的 `/* webpackPrefetch: true *\/`）。
 *
 * ===== 为什么不用 webpack 的魔法注释 =====
 * 本项目是 Vite/Rollup，`/* webpackPrefetch: true *\/` 是 webpack 私有语法，
 * Rollup 只会当普通注释删掉，**不产生任何效果**。
 *
 * ===== Vite 里真正等价的能力有两层 =====
 *   1) 依赖预加载：动态 import 一个 chunk 时，Vite 运行时（__vitePreload）
 *      会把该 chunk 的依赖一并取回，模块之间不串行、少一轮 RTT。
 *      所以路由懒加载在被 import 的瞬间就是"依赖齐全"的，无需额外配置。
 *   2) 空闲预取：就是本文件 —— 首屏稳定后，用户还没点，
 *      利用浏览器空闲时间把"下一步大概率要打开的页面"抓到磁盘缓存。
 *
 * ===== 预取为什么用 <link rel="prefetch"> 而不是直接 import() =====
 * 直接 import() 会让被预取的 chunk 进入 **entry 的静态依赖图**，
 * 于是 Vite 会把它的 CSS 也当成首屏必需塞进 index.html（render-blocking），
 * 首屏反而变慢。用 <link rel="prefetch"> 则：
 *   · 浏览器以最低优先级、闲时下载，进 HTTP 缓存；
 *   · 用户真正 import 同一 URL 时直接命中缓存，不重复下载；
 *   · entry 的依赖图完全不变，首屏一个字节都不多。
 * chunk 的 CDN 绝对地址由构建期插件生成（build/plugin-route-chunk-manifest.ts），
 * 所以这里不需要写死任何文件名。
 *
 * ===== 1Mbps 服务器下的关键取舍 =====
 * 预取必须看网络状况：3G/弱网/开了省流量时预取会抢带宽、拖慢当前页面，
 * 那种情况下宁可不预取（这里用 Network Information API 做闸门）。
 */

/** 用户行为推测表：在 key 页面上时，预取 value 里的页面 */
const LIKELY_NEXT: Record<string, string[]> = {
  // 登录页 → 登录成功后必然进首页
  '/auth/login': ['Home'],
  // 首页 → 常用的几个工具页
  '/': ['InitHome', 'Editor'],
  // 系统管理页面之间互相跳
  '/system/user': ['System/Role', 'System/Dept'],
  '/system/role': ['System/User', 'System/Menu'],
  '/system/dept': ['System/User', 'System/Role'],
  '/factory-orders': ['FactoryOrders'],
};

/** 网络是否"够快"，值得为将来预取（弱网绝对不要预取） */
function networkAllowsPrefetch(): boolean {
  const nav = navigator as any;

  // 用户开了省流量模式，尊重它
  if (nav.connection?.saveData) return false;

  // downlink 单位 Mbps，是估算值；低于 1.5Mbps 视为弱网
  const downlink = nav.connection?.downlink as number | undefined;
  if (typeof downlink === 'number' && downlink > 0 && downlink < 1.5) return false;

  const effectiveType = nav.connection?.effectiveType as string | undefined;
  if (effectiveType && /(^|-)2g$|(^|-)3g$/.test(effectiveType)) return false;

  return true;
}

function onIdle(cb: () => void, timeout = 3000) {
  const ric = (window as any).requestIdleCallback as
    | ((cb: () => void, opts?: { timeout: number }) => number)
    | undefined;
  if (typeof ric === 'function') {
    ric(cb, { timeout });
    return;
  }
  window.setTimeout(cb, 1000);
}

/** 已预取过的 URL，避免重复插 link */
const prefetched = new Set<string>();

/** 以最低优先级预取一个资源（进 HTTP 缓存，不执行） */
function prefetchUrl(url: string): void {
  if (prefetched.has(url)) return;
  prefetched.add(url);

  const link = document.createElement('link');
  link.rel = 'prefetch';
  link.href = url;
  // 跨域资源需要 anonymous，才能命中后面的 CORS 取回
  link.crossOrigin = 'anonymous';
  link.as = url.endsWith('.css') ? 'style' : 'script';
  document.head.appendChild(link);
}

/** 归一化当前路径，用于查表 */
function normalizePath(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1);
  return pathname;
}

/**
 * 主入口：在路由变化后调用，空闲时预取"可能的下一步"。
 */
export function schedulePrefetch(pathname: string): void {
  const current = normalizePath(pathname);

  onIdle(() => {
    // 弱网 / 省流量模式：完全不预取，把带宽留给当前页面
    if (!networkAllowsPrefetch()) return;

    const candidates = (LIKELY_NEXT[current] ?? []).slice(0, 3);

    for (const page of candidates) {
      const urls = routeChunkUrls[page];
      if (!urls) continue;
      for (const url of urls.split(',')) {
        if (url) prefetchUrl(url);
      }
    }
  });
}
