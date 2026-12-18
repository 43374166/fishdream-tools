import React from 'react';
import HeaderBanner from './modules/HeaderBanner';
import LazyLoad from '@/components/LazyLoad';

/**
 * 首页。
 *
 * ⚠️ 这里刻意**不做** `import PerformanceMonitor from './modules/PerformanceMonitor'`。
 *
 * 原因：PerformanceMonitor 内部静态 import 了整个 echarts（压缩后约 1MB）。
 * 一旦静态引入，echarts 就会被算进首页 chunk 的依赖，
 * 用户进首页就得先把 1MB 下完才能看到内容 —— 在 1Mbps 环境下是致命的。
 *
 * 改用 LazyLoad 后：
 *   · 首屏只下载 HeaderBanner（很轻）→ 立刻可见；
 *   · PerformanceMonitor 在浏览器空闲时才发起请求去 CDN 取 echarts；
 *   · CDN 承担这部分字节，服务器一字节都不用出。
 */
function Home() {
  return (
    <div>
      <HeaderBanner />
      <LazyLoad
        loader={() => import('./modules/PerformanceMonitor')}
        defer="idle"
        minHeight={420}
        fallback={
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 420,
              color: 'var(--semi-color-text-2)',
              fontSize: 13,
            }}
          >
            图表模块加载中…
          </div>
        }
        errorFallback={
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 420,
              padding: 24,
              textAlign: 'center',
              color: 'var(--semi-color-text-2)',
              fontSize: 13,
            }}
          >
            图表模块加载失败，不影响首页其他功能。请刷新页面重试。
          </div>
        }
      />
    </div>
  );
}

export default Home;
