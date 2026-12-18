import type { Plugin } from 'vite';

/**
 * 把 index.html 压到极致的 Vite 插件。
 *
 * 背景：服务器只有 1Mbps（≈128KB/s），而 index.html 是**唯一**必须从这台
 * 服务器下载的文件。所以 index.html 每多 1KB，首屏就多 ~10ms 纯等待；
 * 它引用的每个 render-blocking 资源，首屏就多等一轮下载。
 *
 * Vite 默认会往 index.html 里塞两类"好心办坏事"的东西：
 *
 *  1) <link rel="modulepreload"> —— 静态分析出的预加载提示。
 *     本项目路由表约 40 个页面，会被塞进十几个 modulepreload；浏览器会
 *     **同时**下载这些 chunk，把带宽和首屏关键请求（entry / vendor-react）抢光。
 *     这些 chunk 本就该按需加载（用户可能永远不打开），必须删掉。
 *
 *  2) **所有**动态 chunk 的 CSS 都变成 <link rel="stylesheet"> 塞进 <head>。
 *     这是最致命的一条：本项目 lazy chunk 的 CSS 加起来近 1MB
 *     （semi-ui 主题 645KB + monaco 130KB + mermaid 31KB ...），
 *     它们全是 render-blocking —— 首屏要等这 1MB CSS 下完才能出现第一个像素。
 *
 *     实际上 Vite 的运行时（__vitePreload）在真正 import 某个懒加载 chunk 时，
 *     会**自动**把该 chunk 的 CSS 以 <link> 注入到 <head>。
 *     也就是说：这些 CSS 本来就会"用到才加载"，HTML 里预先塞一份纯属多余且有害。
 *
 *     所以这里只保留 **entry chunk 静态可达**的那部分 CSS（首屏渲染真正需要的：
 *     index.scss + UnoCSS 工具类），其余全部交给运行时按需注入。
 *
 *  3) 顺带为 CDN 域名注入一条 preconnect —— 省掉 DNS + TLS 的 RTT，这个是有用的。
 *
 * 说明：modulePreload 的 polyfill 仍然保留（Vite 默认开启）。
 * 它提供动态 import 用的 __vitePreload 运行时函数（按需注入 link / 按序执行），
 * 是正确性的一部分，不是额外下载。
 */
export function pluginHtmlCdn(options: { cdnBase: string; report?: boolean }): Plugin {
  const { cdnBase, report = true } = options;

  let cdnOrigin = '';
  try {
    cdnOrigin = new URL(cdnBase).origin;
  } catch {
    cdnOrigin = '';
  }

  /** 首屏必须的 CSS 文件名（entry chunk 静态可达） */
  const criticalCss = new Set<string>();
  let traced = false;

  return {
    name: 'fishdream:html-cdn',
    apply: 'build',
    enforce: 'post',

    /**
     * 从 entry chunk 出发，只沿**静态 import** 递归，
     * 收集首屏真正需要的 CSS。
     *
     * 为什么不直接用 chunk.viteMetadata.importedCss：
     *   Rollup 的 isImported 标记会把"被任何 chunk 静态引入过"的 CSS 都算进来，
     *   在本项目的分包结构下会把懒加载 chunk 的 CSS 也误判成首屏必需。
     *   自己沿着静态 import 走一遍最准确。
     */
    generateBundle(_outputOptions, bundle) {
      const entry = Object.values(bundle).find(
        (c) => c.type === 'chunk' && c.isEntry,
      ) as (typeof bundle)[string] & { type: 'chunk' } | undefined;

      if (!entry) return;

      const seen = new Set<string>();
      const queue: string[] = [entry.fileName];

      while (queue.length) {
        const fileName = queue.shift()!;
        if (seen.has(fileName)) continue;
        seen.add(fileName);

        const chunk = bundle[fileName];
        if (!chunk || chunk.type !== 'chunk') continue;

        // 该 chunk 自己的 CSS
        for (const css of chunk.viteMetadata?.importedCss ?? []) {
          criticalCss.add(css);
        }
        // 只跟进静态 import（dynamicImports 是懒加载，不算首屏）
        for (const imp of chunk.imports) {
          if (!seen.has(imp)) queue.push(imp);
        }
      }

      traced = true;
      if (report) {
        const sizeOf = (f: string) => {
          const c = bundle[f];
          return c && c.type === 'chunk' ? (c.code.length / 1024).toFixed(0) : '?';
        };
        const total = [...seen]
          .filter((f) => f.endsWith('.js'))
          .reduce((sum, f) => sum + Number(sizeOf(f)), 0);

        console.log(`\n🎯 首屏静态可达依赖（共 ${seen.size} 个 chunk / 压缩前 ${total}KB）:`);
        for (const f of seen) {
          const c = bundle[f];
          if (!c || c.type !== 'chunk') continue;
          const css = [...(c.viteMetadata?.importedCss ?? [])].join(',') || '无';
          console.log(`    · ${f}  ${sizeOf(f)}KB   CSS: ${css}`);
        }
        if (total > 900) {
          console.warn(
            `    ⚠️ 首屏依赖偏大（>900KB）。请检查是否有重型库被写进 manualChunks ——` +
              `\n       那会让 Rollup 把它提升成 entry 的静态 import，详见 vite.config.ts 顶部说明。`,
          );
        }
      }
    },

    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const before = html.length;

        // A. 干掉所有 modulepreload 提示（两种属性顺序都覆盖）
        let out = html.replace(
          /[ \t]*<link\b[^>]*\brel=["']modulepreload["'][^>]*>\s*\n?/gi,
          '',
        );
        out = out.replace(
          /[ \t]*<link\b[^>]*\bhref=["'][^"']+["'][^>]*\brel=["']modulepreload["'][^>]*>\s*\n?/gi,
          '',
        );

        // B. 只保留首屏必需 CSS，删掉懒加载 chunk 的 render-blocking CSS
        let removedCssBytes = 0;
        if (traced && criticalCss.size > 0) {
          out = out.replace(
            /[ \t]*<link\b[^>]*\brel=["']stylesheet["'][^>]*>\s*\n?/gi,
            (tag) => {
              const hrefMatch = tag.match(/href=["']([^"']+)["']/i);
              if (!hrefMatch) return '';
              const href = hrefMatch[1];
              const fileName = href.split('?')[0].split('/').pop() ?? '';
              if (criticalCss.has(fileName)) return tag;

              removedCssBytes += tag.length;
              return '';
            },
          );
        }

        // C. 为 CDN 域名注入 preconnect（提前建连，省 1~2 个 RTT）
        if (cdnOrigin && !out.includes('rel="preconnect"')) {
          out = out.replace(
            /<\/head>/i,
            `    <!-- 提前与 CDN 建连：首屏 JS/CSS 全在 CDN，省掉 DNS+TLS 的 RTT -->\n` +
              `    <link rel="preconnect" href="${cdnOrigin}" crossorigin />\n` +
              `    <link rel="dns-prefetch" href="${cdnOrigin}" />\n` +
              `  </head>`,
          );
        }

        if (report) {
          console.log(
            `\n📉 index.html 瘦身: ${(before / 1024).toFixed(2)}KB → ${(out.length / 1024).toFixed(2)}KB` +
              `（删除 modulepreload 与 ${removedCssBytes}B 懒加载 CSS link）` +
              `\n   每次访问少占服务器 ${before - out.length}B 带宽\n`,
          );
        }

        return out;
      },
    },
  };
}
