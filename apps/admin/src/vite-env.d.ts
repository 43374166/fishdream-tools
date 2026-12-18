/// <reference types="vite/client" />
declare module 'dom-to-image';
declare module 'postcss-pxtorem';
declare module 'lodash';

/**
 * 构建期生成的"路由 -> chunk CDN 地址"清单（见 build/plugin-route-chunk-manifest.ts）。
 * key 是页面模块名（如 "Home"、"System/User"），value 是逗号分隔的 CDN 绝对 URL。
 */
declare module 'virtual:route-chunks' {
  const manifest: Record<string, string>;
  export default manifest;
}
