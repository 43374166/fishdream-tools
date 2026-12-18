import type { Plugin } from 'vite';

/**
 * 生成"路由 -> chunk 文件"映射的虚拟模块（供空闲预取使用）。
 *
 * ===== 为什么需要它 =====
 *
 * 空闲预取（src/common/prefetch.ts）想要"提前把下一个页面抓到浏览器缓存里"。
 * 最直觉的写法是直接调用那个动态 import：
 *
 *     await import('/src/pages/Editor/index.tsx');   // ← 千万别这么写
 *
 * 问题在于：**预取也会把该 chunk 变成 entry 的静态可达节点**，
 * 于是
 *   · Vite 会为该 chunk 往 index.html 注入 render-blocking 的 CSS <link>；
 *   · 它的依赖（markdown / editor / flow ...）会被一并视为首屏必需。
 * 结果就是"为了优化而预取"反而把首屏拖胖了 —— 本项目的 CSS 追踪一开始
 * 就把 markdown(31KB) / editor / flow 误判成首屏必需，正是这个原因。
 *
 * 正确做法（本插件的做法）：
 *   构建期把每个路由页面对应的 chunk 文件收集成一份清单，
 *   运行时只做 `<link rel="prefetch" href="<CDN 绝对地址>">` ——
 *   · 浏览器用最低优先级、在空闲时去取，取回来进 HTTP 缓存；
 *   · 用户真正 import 同一个 URL 时直接命中缓存，不会重复下载；
 *   · 完全不影响 entry 的静态依赖图，首屏一个字节都不会多。
 */

/** 虚拟模块 id */
export const VIRTUAL_PREFETCH_MANIFEST = 'virtual:route-chunks';
const RESOLVED_ID = '\0' + VIRTUAL_PREFETCH_MANIFEST;

export interface RouteChunkManifestOptions {
  /** CDN 绝对前缀（末尾带 /），用于把 chunk 文件名拼成可直接 prefetch 的 URL */
  cdnBase: string;
}

/**
 * 把入口文件路径转成"路由模块名"，与 src/common/prefetch.ts 的约定一致。
 *   src/pages/Home/index.tsx          -> Home
 *   src/pages/System/User/index.tsx   -> System/User
 *   src/pages/Gadgets/QrCode/index.tsx-> Gadgets/QrCode
 */
function entryToPageName(entryFileName: string): string | null {
  const normalized = entryFileName.replace(/\\/g, '/');
  const match = normalized.match(/(?:^|\/)src\/pages\/(.+)\/index\.tsx$/);
  return match ? match[1] : null;
}

/** 开发模式下的空桩：让 `import 'virtual:route-chunks'` 在 dev 下也能解析 */
export function pluginRouteChunkManifestDevStub(): Plugin {
  return {
    name: 'fishdream:route-chunk-manifest-dev-stub',
    apply: 'serve',
    resolveId(id) {
      if (id === VIRTUAL_PREFETCH_MANIFEST) return RESOLVED_ID;
      return null;
    },
    load(id) {
      if (id === RESOLVED_ID) {
        // dev 下没有构建产物、也没有 CDN 地址，预取无意义 → 返回空清单
        return 'export default {};';
      }
      return null;
    },
  };
}

export function pluginRouteChunkManifest(options: RouteChunkManifestOptions): Plugin {
  const { cdnBase } = options;
  let manifestJson = '{}';

  const normalizeBase = (b: string) => (b.endsWith('/') ? b : b + '/');

  return {
    name: 'fishdream:route-chunk-manifest',
    apply: 'build',

    resolveId(id) {
      if (id === VIRTUAL_PREFETCH_MANIFEST) return RESOLVED_ID;
      return null;
    },

    load(id) {
      if (id === RESOLVED_ID) {
        return `export default ${manifestJson};`;
      }
      return null;
    },

    generateBundle(_outputOptions, bundle) {
      const base = normalizeBase(cdnBase);
      const map: Record<string, string> = {};

      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk' || !chunk.isDynamicEntry) continue;

        // 找出这个动态入口对应的是哪个页面（facadeModuleId 是最可靠的来源）
        const source = chunk.facadeModuleId ?? '';
        const pageName = entryToPageName(source);
        if (!pageName) continue;

        // 该页面自身的 chunk + 它同步依赖的 chunk，都要预取，否则预取不完整
        const files = new Set<string>([chunk.fileName]);
        for (const dep of chunk.imports) {
          const depChunk = bundle[dep];
          if (depChunk?.type === 'chunk') files.add(depChunk.fileName);
        }

        map[pageName] = [...files].map((f) => base + f).join(',');
      }

      manifestJson = JSON.stringify(map);
      console.log(
        `\n🔮 路由预取清单: ${Object.keys(map).length} 个页面 chunk ` +
          `（空闲时以 <link rel="prefetch"> 预热，不影响首屏依赖图）\n`,
      );
    },
  };
}
