/**
 * 动静分离部署配置（前端 + 构建脚本 + 运行时共用的唯一事实来源）
 *
 * 架构：
 *   ┌──────────────┐   静态资源(JS/CSS/图片/字体)   ┌───────────────┐
 *   │  浏览器      │ ─────────────────────────────► │ 华为云 OBS     │
 *   │              │        (经 CDN 加速)           │ + CDN 加速域名 │
 *   │              │                                └───────────────┘
 *   │              │   index.html (仅此一个文件)     ┌───────────────┐
 *   │              │ ─────────────────────────────► │ 1Mbps 服务器   │
 *   │              │   /prod-api/** (反向代理)       │ Nginx + Go     │
 *   └──────────────┘                                └───────────────┘
 *
 * 1Mbps ≈ 128 KB/s。带宽瓶颈只在服务器，所以目标是：
 *   「服务器只负责吐一个几 KB 的 index.html，其余全部走 CDN」。
 */

/**
 * OBS 桶访问地址（必须与 fish-dream-go/.env 的 OBS_BUCKET_URL 一致）
 *
 * 当前桶：fishdream（华北-北京四）
 *
 * ⚠️ 换桶 / 换区域时，这里和 fish-dream-go/.env 必须**一起**改。
 *    否则前端产物会被传到 A 桶，而 index.html 引用的是 B 桶 → 整站白屏。
 */
export const OBS_BUCKET_URL = 'https://fishdream.obs.cn-north-4.myhuaweicloud.com';

/**
 * 静态资源在 OBS 中的对象前缀。
 * 该桶同时用于业务文件上传（md2card-files/、images/ 等），
 * 前端产物独立放一个前缀，互不干扰，也方便单独设置 CDN 缓存规则。
 */
export const OBS_ASSET_PREFIX = 'md2card';

/**
 * CDN 加速域名（末尾必须带 /）。
 *
 * ⚠️ 上线前请把它改成为该 OBS 桶绑定好的 CDN 加速域名，例如
 *      https://cdn.fishdream.xyz/
 *    并在华为云 CDN 把回源地址指向 OBS 桶域名。
 *
 * 临时也可直接用 OBS 桶域名（未绑 CDN 时可用，但速度/缓存/防盗链能力弱很多）。
 */
export const CDN_BASE = `${OBS_BUCKET_URL}/${OBS_ASSET_PREFIX}/`;

/**
 * 服务器 Nginx 的站点根目录（index.html 的落地位置）。
 * tools.fishdream.xyz:10443 的 server 块指向 /opt/fishdream/tools/current。
 */
export const SERVER_HTML_ROOT = '/opt/fishdream/tools/current';

/** 部署服务器（家庭宽带服务器；旧云服务器 1.94.246.32 已停用） */
export const SERVER_HOST = '192.168.1.36';
export const SERVER_USER = 'root';
export const SERVER_PORT = 22;

/** 后端 Go 服务地址（Nginx 反代目标） */
export const BACKEND_ORIGIN = 'http://127.0.0.1:8899';

/** 前端请求后端的统一前缀（.env.prod 的 VITE_APP_BASE_API） */
export const API_PREFIX = '/prod-api';

/**
 * 判断当前 CDN 配置是否还是占位/未绑定状态。
 * deploy.js 会用它做上线前拦截，避免把 index.html 发出去之后整个站点白屏。
 */
export function isCdnBasePlaceholder(cdnBase: string = CDN_BASE): boolean {
  return (
    !cdnBase.startsWith('https://') ||
    cdnBase.includes('你的') ||
    cdnBase.includes('your-cdn') ||
    cdnBase.includes('example.com')
  );
}

/** OBS 桶名 / 区域（obsutil 使用；AK/SK 只走环境变量，绝不写进仓库） */
export const OBS_BUCKET = 'fishdream';
export const OBS_ENDPOINT_HOST = 'obs.cn-north-4.myhuaweicloud.com';
