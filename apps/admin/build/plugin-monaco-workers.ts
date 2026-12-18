import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import type { Plugin, ResolvedConfig } from 'vite';

// vite.config.ts 会被 Vite 打成 ESM 再加载，此时没有 CommonJS 的 require，
// 必须用 createRequire 自己造一个（否则报 "__require.resolve is not a function"）。
const nodeRequire = createRequire(import.meta.url);

/**
 * Monaco 编辑器 Worker 打包插件（替代原 vite-plugin-monaco-editor 的封装）。
 *
 * ===== 为什么不用现成的 vite-plugin-monaco-editor =====
 *
 * 原插件 `vite-plugin-monaco-editor@1.1.0` 在 `base` 是**绝对 URL** 时会直接崩：
 *
 *   writeBundle() {
 *     const distPath = path.join(root, outDir, base, publicPath);
 *     fs.mkdirSync(distPath, { recursive: true });   // ← base = https://cdn.xxx/
 *   }
 *   // => ENOENT: mkdir 'dist\https:\cdn.xxx\monacoeditorwork'
 *
 * 它把用于浏览器 URL 的 base 直接当成了本地文件路径。这是"动静分离"
 * （base 必须是 CDN 绝对地址）场景下的硬伤，只能替换掉。
 *
 * 另外原插件会通过 transformIndexHtml 往 **index.html 里内联一段 3.7KB 的
 * MonacoEnvironment worker 路径脚本**。我们的 index.html 是唯一走 1Mbps
 * 服务器的文件，这 3.7KB 纯属浪费，而且没有任何客户端会用不到 Monaco 却先
 * 下载这段配置。本插件把它改为注入到 **monaco chunk 内部**：
 * 只有真正加载 Monaco 时才付出这几 KB。
 *
 * ===== 本插件做三件事 =====
 *   1. 用 esbuild 把 5 个 Monaco worker 打成独立 bundle，输出到 dist（随后同步到 OBS）；
 *   2. 把 worker 的 CDN 绝对 URL 注入 monaco chunk 顶部（不进 index.html）；
 *   3. 正确区分"浏览器 URL"和"本地磁盘路径"，兼容绝对 URL 的 base。
 */

/** Monaco 语言标签 -> worker 源文件（相对 monaco-editor/esm/vs） */
const LANGUAGE_WORKERS: Record<string, string> = {
  editorWorkerService: 'editor/editor.worker.js',
  css: 'language/css/css.worker.js',
  html: 'language/html/html.worker.js',
  json: 'language/json/json.worker.js',
  typescript: 'language/typescript/ts.worker.js',
};

/** 除默认 labels 外，还需要把别名映射到同一份 worker */
const EXTRA_LABELS: Record<string, string> = {
  javascript: 'typescript',
  less: 'css',
  scss: 'css',
  handlebars: 'html',
  razor: 'html',
};

export interface MonacoWorkersPluginOptions {
  /** 浏览器访问 worker 的二级路径，与 assetsDir 同级 */
  publicPath?: string;
  /** 需要打包的语言 worker */
  languageWorkers?: Array<keyof typeof LANGUAGE_WORKERS | string>;
  /** 注入到哪个 chunk 里（按 chunk 名匹配） */
  targetChunkName?: string | RegExp;
  /** 顺便把 HTML 里可能残留的 MonacoEnvironment 内联脚本删掉 */
  stripFromHtml?: boolean;
}

export function pluginMonacoWorkers(options: MonacoWorkersPluginOptions = {}): Plugin {
  const {
    publicPath = 'monacoeditorwork',
    languageWorkers = ['editorWorkerService', 'css', 'html', 'json', 'typescript'],
    targetChunkName = 'monaco',
    stripFromHtml = true,
  } = options;

  let config: ResolvedConfig;
  let outDirAbs = '';
  /** worker 文件在 CDN 上的绝对 URL，按 label 索引 */
  const workerUrls: Record<string, string> = {};
  /** label -> worker 文件名 */
  const workerFiles: Record<string, string> = {};

  const isCdnBase = (base: string) => /^((https?:)|(file:)|(\/\/))/.test(base);

  /** 把 base + 相对路径拼成浏览器可用 URL（正确处理绝对 URL / 相对路径两种 base） */
  function toBrowserUrl(relative: string): string {
    const base = config.base;
    if (isCdnBase(base)) {
      return `${base.replace(/\/?$/, '/')}${relative.replace(/^\//, '')}`;
    }
    return `/${relative.replace(/^\//, '')}`;
  }

  function resolveWorkerEntry(file: string): string {
    const rel = path.join('node_modules', 'monaco-editor', 'esm', 'vs', file);
    try {
      return nodeRequire.resolve(path.join(config.root, rel));
    } catch {
      return nodeRequire.resolve(rel);
    }
  }

  return {
    name: 'fishdream:monaco-workers',
    apply: 'build',

    configResolved(resolved) {
      config = resolved;
      outDirAbs = path.resolve(resolved.root, resolved.build.outDir);

      // 计算每个 label 对应的 worker URL
      for (const label of languageWorkers) {
        const src = LANGUAGE_WORKERS[label];
        if (!src) continue;
        const fileName = path.basename(src);
        workerFiles[label] = fileName;
        workerUrls[label] = toBrowserUrl(`${publicPath}/${fileName}`);
      }
      // 别名 label 复用同一份 worker
      for (const [alias, target] of Object.entries(EXTRA_LABELS)) {
        if (workerUrls[target]) {
          workerFiles[alias] = workerFiles[target];
          workerUrls[alias] = workerUrls[target];
        }
      }
    },

    // 1) 注入 worker 配置到 monaco chunk 顶部（而不是 index.html）
    renderChunk(code, chunk) {
      const matched =
        typeof targetChunkName === 'string'
          ? chunk.name === targetChunkName
          : targetChunkName.test(chunk.name);
      if (!matched) return null;

      const env = `self["MonacoEnvironment"] = { getWorkerUrl: function (moduleId, label) {
  var paths = ${JSON.stringify(workerUrls)};
  var url = paths[label] || paths["editorWorkerService"];
  // worker 在 CDN（跨域）上，必须先 importScripts 再用 Blob 规避同源限制
  return URL.createObjectURL(new Blob(["/** " + label + " */importScripts(\\"" + url + "\\");"], { type: "application/javascript" }));
} };\n`;

      return { code: env + code, map: null };
    },

    // 2) 兜底：抹掉 HTML 里可能存在的 MonacoEnvironment 内联脚本
    transformIndexHtml: stripFromHtml
      ? {
          order: 'pre',
          handler(html) {
            return html.replace(
              /<script>\s*self\["MonacoEnvironment"\][\s\S]*?<\/script>\s*/gi,
              '',
            );
          },
        }
      : undefined,

    // 3) 用 esbuild 打包 worker 并写入 dist
    async writeBundle() {
      const esbuild = await import('esbuild');
      const workDir = path.resolve(outDirAbs, publicPath);

      if (!fs.existsSync(workDir)) fs.mkdirSync(workDir, { recursive: true });

      await Promise.all(
        languageWorkers.map(async (label) => {
          const src = LANGUAGE_WORKERS[label];
          if (!src) {
            console.warn(`[monaco-workers] 未知的 languageWorker: ${label}，已跳过`);
            return;
          }
          const outfile = path.join(workDir, path.basename(src));
          await esbuild.build({
            entryPoints: [resolveWorkerEntry(src)],
            bundle: true,
            format: 'iife',
            target: 'es2020',
            minify: true,
            outfile,
            legalComments: 'none',
            logLevel: 'warning',
          });
          const kb = (fs.statSync(outfile).size / 1024).toFixed(0);
          console.log(`  ✔ monaco worker: ${publicPath}/${path.basename(src)} (${kb} KB)`);
        }),
      );
    },
  };
}
