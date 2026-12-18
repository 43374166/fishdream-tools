import { defineConfig, loadEnv, type ConfigEnv, type UserConfig, type PluginOption } from 'vite'
import * as path from 'path'
import postCssPxToRem from 'postcss-pxtorem'
import { setupVitePlugins } from './src/common/plugins'
import { createViteProxy } from './src/common/apiPorxy'
import { getBuildTime } from './src/common/time'
import { pluginHtmlCdn } from './build/plugin-html-cdn'
import { pluginMonacoWorkers } from './build/plugin-monaco-workers'
import { pluginRouteChunkManifest, pluginRouteChunkManifestDevStub } from './build/plugin-route-chunk-manifest'
import { pluginDeployMeta } from './build/plugin-deploy-meta'
import { compression } from 'vite-plugin-compression2'
import type { MinifyOptions } from 'terser'
import {
  CDN_BASE,
  OBS_ASSET_PREFIX,
  OBS_BUCKET,
  OBS_ENDPOINT_HOST,
  SERVER_HOST,
  SERVER_USER,
  SERVER_PORT,
  SERVER_HTML_ROOT,
  BACKEND_ORIGIN,
  API_PREFIX,
  isCdnBasePlaceholder,
} from './src/common/deployConfig'

/**
 * ⚠️ 关于手动分包（manualChunks）的一条硬结论，改配置前务必读完：
 *
 * **不要为了把 echarts / mermaid / monaco / three 等重型库"拆成独立 chunk"
 * 而给它们写 manualChunks。** 那样做会**破坏懒加载**，让首屏反而变慢。
 *
 * 原因：manualChunks 返回的名字对 Rollup 是强约束，它会把该 chunk 当成
 * "稳定的具名 chunk"，从而提升成 entry 的静态 import。实测：
 *
 *   manualChunks 里声明 { name: 'markdown', test: /mermaid|katex|.../ }
 *   ↓
 *   dist/js/index.js        → import "./markdown.BbwSTa7I.js"   // 2.5MB
 *   dist/js/vendor-semi.js  → import "./markdown.BbwSTa7I.js"
 *   ↓
 *   首屏白白多下载 717KB(gzip)，而 entry 代码里搜不到 mermaid/katex/marked
 *   任何一个符号，markdown chunk 的 import 列表也是空的 —— 纯属无用下载。
 *
 * 正确做法：**只手动声明"所有页面都必需"的公共库**（react 全家桶、semi-ui），
 * 其余（包括重型库）一律 `return undefined` 交给 Rollup 自动分包 ——
 * Rollup 会按真实依赖图与动态 import 边界切分，只被懒加载页面用到的重型库
 * 自然只会出现在 dynamicImports 里，首屏一个字节都不会碰。
 *
 * 实测效果：entry 静态可达图 = entry(93KB gzip) + vendor-react(66KB) + vendor-semi(476KB)。
 */

export default defineConfig((configEnv: ConfigEnv): UserConfig => {
  const viteEnv = loadEnv(configEnv.mode, process.cwd()) as unknown as Env.ImportMeta;
  const buildTime = getBuildTime();
  const enableProxy = configEnv.command === 'serve' && !configEnv.isPreview;
  const isBuild = configEnv.command === 'build';

  // 是否强制使用 terser 压缩（默认 esbuild，原因见 build.minify 处的注释）
  const useTerser = process.env.USE_TERSER === '1' || process.env.USE_TERSER === 'true';

  // 是否产出 .gz / .br 预压缩文件。
  // 默认关闭：更推荐在华为云 CDN 控制台开「智能压缩」（源站→CDN 流量不计费，
  // 而把 .gz 传上 OBS 反而会让 CDN 把 .gz 当普通文件下发，除非用元数据
  // Content-Encoding 精确声明，容易踩坑）。需要预压缩时：
  //   set PRE_COMPRESS=1 && yarn build
  const preCompress = process.env.PRE_COMPRESS === '1' || process.env.PRE_COMPRESS === 'true';

  const terserOptions: MinifyOptions = {
    compress: {
      drop_console: true,
      drop_debugger: true
    },
    format: {
      comments: false
    }
  };

  /**
   * ===== 动静分离第一核心：base =====
   *
   * build 时把 base 设为 CDN 绝对地址，Vite 产出的 index.html 里
   * 所有 <script src> / <link href> 都会变成 https://cdn.xxx/... 绝对路径。
   *
   * 为什么能解决 1M 带宽瓶颈：
   *   服务器上只剩 index.html 一个文件（几 KB），
   *   其余几 MB 的 JS/CSS 全部由 CDN 边缘节点承担，
   *   并且用户一旦访问过就命中浏览器强缓存（contenthash 不变 → 不发请求）。
   *
   * dev 模式保持 '/'，否则 HMR/资源请求会被指到 CDN 上，本地调试直接坏掉。
   */
  const base = isBuild
    ? (process.env.CDN_BASE_URL || viteEnv.VITE_CDN_BASE_URL || CDN_BASE)
    : '/';

  if (isBuild && isCdnBasePlaceholder(base)) {
    console.warn(
      '\n⚠️  [vite] CDN_BASE 仍是占位/未绑定 CDN 的地址：' + base +
      '\n    产物会引用该地址。请在 src/common/deployConfig.ts 改成真实 CDN 域名，' +
      '\n    或设置环境变量 CDN_BASE_URL=https://cdn.你的域名/ 后重新构建。\n'
    );
  }

  const plugins: PluginOption[] = [
    ...(setupVitePlugins() as PluginOption[]),
    // Monaco worker 打包 + worker 配置注入到 monaco chunk（详见插件注释）
    pluginMonacoWorkers({
      languageWorkers: ['editorWorkerService', 'css', 'html', 'json', 'typescript'],
      targetChunkName: 'monaco',
    }),
    // 删掉 modulepreload 与懒加载 chunk 的 render-blocking CSS + 注入 CDN preconnect
    pluginHtmlCdn({ cdnBase: base }),
    // 生成"路由 -> chunk CDN 地址"清单，供空闲预取使用（构建期产出，不写死文件名）
    pluginRouteChunkManifest({ cdnBase: base }),
    // dev 下的空桩，让 `import 'virtual:route-chunks'` 在开发模式也能解析
    pluginRouteChunkManifestDevStub(),
    // 产出 dist/deploy-meta.json，让 scripts/deploy.js 读到与实际打包一致的 CDN/桶配置
    isBuild &&
      pluginDeployMeta({
        cdnBase: base,
        assetPrefix: OBS_ASSET_PREFIX,
        obsBucket: OBS_BUCKET,
        obsEndpoint: OBS_ENDPOINT_HOST,
        serverHost: SERVER_HOST,
        serverUser: SERVER_USER,
        serverPort: SERVER_PORT,
        serverHtmlRoot: SERVER_HTML_ROOT,
        backendOrigin: BACKEND_ORIGIN,
        apiPrefix: API_PREFIX,
        cdnIsPlaceholder: isCdnBasePlaceholder(base),
        version: process.env.npm_package_version || '0.0.0',
        buildTime,
      }),
  ];

  if (preCompress && isBuild) {
    plugins.push(
      compression({
        // 同时产出 .gz 和 .br；CDN/Nginx 按客户端 Accept-Encoding 择优下发
        algorithms: ['gzip', 'brotliCompress'],
        // 小于 1KB 的文件压缩后可能更大，跳过
        threshold: 1024,
        // 只对文本类资源预压缩；图片/字体本身已压缩，再压没意义
        include: [/\.(js|mjs|css|html|svg|json|txt)$/],
        exclude: [/\.(gz|br)$/],
        // 保留原文件：OBS 上必须有未压缩版本作为兜底（客户端不支持 br/gzip 时）
        deleteOriginalAssets: false,
        logLevel: 'info',
      }) as unknown as PluginOption,
    );
  }

  const config: UserConfig = {
    base,
    plugins,
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src')
      }
    },
    css: {
      preprocessorOptions: {
        scss: {
          charset: false
        }
      },
      postcss: {
        plugins: [
          postCssPxToRem({
            rootValue: 16,
            propList: ['*', '!border'],
            selectorBlackList: ['.el-'],
            replace: true,
            mediaQuery: false,
            minPixelValue: 0,
            exclude: /(\/|\\)(node_modules)(\/|\\)/,
          })
        ]
      }
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-router-dom",
        "@douyinfe/semi-ui",
        "axios"
      ],
      // 排除大型库，按需加载
      exclude: ["monaco-editor", "echarts", "mermaid", "katex"]
    },
    define: {
      BUILD_TIME: JSON.stringify(buildTime),
      global: 'globalThis'
    },
    server: {
      open: false,
      port: 8890,
      proxy: createViteProxy(viteEnv, enableProxy),
      host: true,
      cors: true,
    },
    esbuild: {
      pure: ['console.log'],
      drop: ['debugger'],
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      emptyOutDir: true,
      /**
       * ⚠️ worker 必须打成**经典脚本（iife）**，不要改成 'es'。
       *
       * 原因：build.base 是 CDN 绝对地址，`new Worker(cdn绝对地址)` 会被浏览器的
       * 同源策略直接拒绝（SecurityError: Failed to construct 'Worker'）。
       * 所以 src/utils/Upload/spawnWorker.ts 用
       *     Blob(`importScripts("<cdn绝对地址>")`)  ->  new Worker(blobUrl)
       * 的代理方式绕过同源限制（importScripts 允许跨域，Monaco worker 也是这套）。
       *
       * 而 importScripts **只能加载经典脚本**：一旦 worker 产物变成 ESM
       * （含 import/export），importScripts 会立刻抛
       * "SyntaxError: import declarations may only appear at top level of a module"，
       * 大文件上传的切片环节就整条挂掉。Vite 5+ 的默认值已是 'iife'，
       * 这里显式写死，避免以后手滑改成 'es' 而把线上功能改坏。
       */
      worker: {
        format: 'iife',
      },
      // 单个 chunk 超过 500KB 就告警：便于守住"首屏体积"这条线
      chunkSizeWarningLimit: 500,
      // 产物要上传 CDN，带 sourcemap 会把整包体积翻数倍，默认关闭
      sourcemap: viteEnv.VITE_SOURCE_MAP === 'Y',
      // 明确开启 CSS 代码分割：让 entry 的 CSS 和 semi-ui 的巨型主题 CSS 分开，
      // entry CSS 才能保持很小
      cssCodeSplit: true,
      // 本工程依赖体积巨大（mermaid / katex / echarts / monaco ...），
      // 用 terser 压缩会在默认 2GB 堆上直接 OOM：
      //   FATAL ERROR: Ineffective mark-compacts near heap limit ... JavaScript heap out of memory
      // （机器只有 8GB 内存，即使把 --max-old-space-size 调大也很容易拖垮系统）
      // esbuild 压缩同样产出压缩后的 JS，内存占用约为 terser 的 1/20、速度快 20 倍以上。
      // 确实需要 terser 的极限压缩率时：
      //   set NODE_OPTIONS=--max-old-space-size=6144 && set USE_TERSER=1 && yarn build
      minify: useTerser ? 'terser' : 'esbuild',
      terserOptions: useTerser ? terserOptions : undefined,
      rollupOptions: {
        output: {
          /**
           * ⚠️ 必须关闭 Rollup 的"传递依赖提升"（hoistTransitiveImports）。
           *
           * Rollup 默认会为了让每个 chunk 都能"独立加载"，自动把**共享的传递依赖**
           * 提升成显式静态 import，于是依赖图会变成：
           *
           *   entry ─► vendor-semi ─► vendor-misc ─► 重型库 chunk ─► ...
           *
           * 结果是 entry 的静态可达图被"传染"式放大：首屏被迫下载
           * markdown、echarts 这些本该懒加载的 chunk，
           * index.html 里也会被塞进它们对应的 render-blocking CSS。
           *
           * 本项目的 chunk 全部由浏览器按需加载，依赖由各自的 chunk 自行 import，
           * 不需要这种预提升。关掉后 entry 的静态可达图只剩
           * vendor-react / vendor-semi / vendor-misc 这几个人人必备的包。
           */
          hoistTransitiveImports: false,

          /**
           * ===== 动静分离第二核心：contenthash + 分目录 =====
           *
           * 用 [hash]（Rollup 的 contenthash）而不是 [name]：
           * 内容变了 hash 才变 → 没变的文件永远命中浏览器强缓存，
           * 用户第二次进来**一个字节都不用从服务器/ CDN 重新下载**。
           *
           * 分目录（js/css/img/fonts）便于在 CDN 上按目录配置缓存策略，
           * 也便于 deploy.js 做增量同步。
           */
          chunkFileNames: 'js/[name].[hash].js',
          entryFileNames: 'js/[name].[hash].js',
          assetFileNames: (assetInfo) => {
            const extType = assetInfo.name?.split('.').pop()?.toLowerCase();
            if (extType) {
              if (/css/.test(extType)) {
                return 'css/[name].[hash][extname]';
              }
              if (/png|jpe?g|gif|svg|webp|ico|avif/.test(extType)) {
                return 'img/[name].[hash][extname]';
              }
              if (/woff2?|ttf|eot|otf/.test(extType)) {
                return 'fonts/[name].[hash][extname]';
              }
            }
            return 'assets/[name].[hash][extname]';
          },

          /**
           * ===== 分包策略（Vendor Splitting）=====
           *
           * 目标：
           *   vendor-react : react / react-dom / react-router / redux —— 首屏必需，长期不变
           *   vendor-semi  : @douyinfe/semi-ui + semi-icons —— UI 库，体积大但稳定
           *   <重型库>     : echarts / mermaid / monaco 等各成一个 chunk，
           *                  只有对应页面被访问时才下载
           *   业务代码     : 每个路由页面一个 chunk（见 routes/router.tsx 的 lazy）
           *
           * ===== 两个必须知道的坑（都踩过了，别改回去）=====
           *
           * 坑 1：**不要写"兜底 chunk"**（例如 `return 'vendor-misc'`）。
           *   manualChunks 的返回值是强约束，Rollup 会把所有返回该名字的模块塞进同一个
           *   chunk，且不允许再拆。用兜底名把上百个不相干的三方库（lodash /
           *   html-to-docx / lottie ...）归到一起，就会得到一个 1.5MB+
           *   的巨石，并被提升进 entry 的静态依赖图 —— 首屏被迫下载它。
           *   不需要手动拆的库，**返回 undefined 让 Rollup 自动分包**即可。
           *
           * 坑 2：**手动 chunk 之间会互相 import，把对方拖成"首屏必需"**。
           *   给 `@douyinfe` 单独成 chunk 时，这个 chunk 会和 business 代码互相引用，
           *   结果 vendor-semi → 编辑器 chunk(约 2MB) → ... 形成链式静态依赖，
           *   懒加载形同虚设（index.html 里还会多出它们的 render-blocking CSS）。
           *
           *   解决办法：重型库只在**确实是懒加载**时才单独命名，并且用
           *   `getModuleInfo(id).dynamicImporters` 来判断 —— 只有存在动态导入者时，
           *   这个模块才该被拆成独立 chunk；否则它一定是首屏需要的，交给 Rollup 自动处理。
           *
           * 实测：修正后 entry 的静态可达图从 8 个 chunk（含多个本应懒加载的重型库
           * chunk）收敛到 3 个（entry + vendor-react + vendor-semi）。
           */
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;

            // React 运行时 + 路由 + 状态管理：首屏必需，且几乎永不变化。
            // 这些是"所有页面都要"的公共依赖，分组不会引入额外的首屏体积。
            if (
              /[\\/]node_modules[\\/](react|react-dom|react-is|scheduler|react-router|react-router-dom|@remix-run[\\/]router|react-redux|@reduxjs[\\/]toolkit|redux|redux-thunk|immer|reselect|use-sync-external-store)[\\/]/.test(id)
            ) {
              return 'vendor-react';
            }

            // Semi Design UI 库（首屏 Layout / App 即用到，属于必经依赖）
            if (/[\\/]node_modules[\\/]@douyinfe[\\/]/.test(id)) {
              return 'vendor-semi';
            }

            // 其余全部（含 echarts / mermaid / monaco 等重型库）
            // 一律交给 Rollup 自动分包。
            //
            // 为什么连重型库也不手动拆？—— 因为把它写进 manualChunks 会**破坏懒加载**。
            // 实测（curl 首次访问就会发生）：
            //   手动声明 { name: 'markdown', test: /mermaid|katex|.../ } 后，
            //   Rollup 会把它作为"稳定的具名 chunk"提升为 entry 的静态 import：
            //     index.js → import "./markdown.BbwSTa7I.js"        （2.5MB，即使代码里根本没引用）
            //     vendor-semi.js → import "./markdown.BbwSTa7I.js"
            //   结果首屏凭空多下载 717KB(gzip)。而 markdown chunk 内部 import 列表是空的，
            //   entry 里也搜不到 mermaid / katex / marked 任何一个符号 —— 纯属白下。
            //
            // 交给 Rollup 自动分包后，它按**真实依赖图 + 动态 import 边界**切分：
            //   只被懒加载页面用到的重型库，自然只会出现在 `dynamicImports` 里，
            //   首屏一个字节都不会碰。
            //
            // 代价：重型库的 chunk 名变成自动生成的名字（如 index.XXXX.js）。
            // 如果确实需要稳定命名，请用 `chunkFileNames` 函数按 chunk 内容命名，
            // **不要**回到 manualChunks —— 那会重新引入上面这个首屏膨胀问题。
            return undefined;
          },
        }
      }
    }
  };

  return config;
})
