import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { schedulePrefetch } from '@/common/prefetch';

/**
 * 空闲预取调度器（挂在 App 顶层，无 UI）。
 *
 * 之前的实现用 ``import(`@/pages/${componentPath}`)`` 做预加载，
 * 在 Vite 里这种**完全动态**的路径无法在构建期分析，会直接报
 * "The above dynamic import cannot be analyzed by Vite"，也就是预加载其实从来没生效过。
 *
 * 现在改为：路由变化 → 浏览器空闲 → 按 src/common/prefetch.ts 的策略预取，
 * 并且会根据网络状况（Network Information API）自动决定要不要预取。
 *
 * 在 1Mbps 架构下的定位：预取发生在**首屏已经渲染完成之后**，
 * 且拉取的是 CDN 上的资源，不会占用服务器那 128KB/s 的宝贵带宽。
 */
const PreloadStrategy: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    schedulePrefetch(location.pathname);
  }, [location.pathname]);

  return null;
};

export default PreloadStrategy;
