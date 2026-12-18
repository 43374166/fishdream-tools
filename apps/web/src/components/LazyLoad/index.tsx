import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';

/**
 * 组件级懒加载（重型组件的"按需下载"开关）。
 *
 * 路由级懒加载（见 src/routes/router.tsx）解决的是"不同页面分不同包"，
 * 但同一个页面内部往往还有"首屏根本不需要"的重型组件 —— 典型例子：
 *   · ECharts 图表（echarts 本体 ~1MB）
 *   · Monaco 代码编辑器（数 MB）
 *   · 只在点开时才用的长弹窗 / 设置抽屉
 *   · 首屏在视口外、要滚动才看得到的模块
 *
 * 这些组件如果被页面静态 import，就会被打进该页面的 chunk，
 * 用户一进页面就得把几 MB 下完。用本组件包一层后：
 *   · 默认策略 (defer='idle')：首屏渲染完成后浏览器空闲时才去下载；
 *   · defer='visible'：滚动到可视区域（提前 200px）才下载，适合长页面的底部模块；
 *   · defer='interaction'：hover/点击时才下载。
 *
 * 对 1Mbps 服务器的意义：首屏关键路径上的字节数被压到最小，
 * 用户"看到内容"的时间和"能操作"的时间解耦。
 */

type DeferStrategy = 'idle' | 'visible' | 'interaction' | 'immediate';

export interface LazyLoadProps {
  /** 动态导入工厂，例如 () => import('./modules/PerformanceMonitor') */
  loader: () => Promise<{ default: ComponentType<any> }>;
  /** 加载中显示的占位内容 */
  fallback?: React.ReactNode;
  /** 动态 import 失败时的兜底内容；不传时用 fallback */
  errorFallback?: React.ReactNode;
  /** 延迟加载策略，默认 'idle' */
  defer?: DeferStrategy;
  /** 传给被加载组件的 props */
  componentProps?: Record<string, any>;
  /** 自定义外层容器样式（defer='visible' 时用于占位，避免布局抖动） */
  style?: React.CSSProperties;
  className?: string;
  /** 最小占位高度（px），defer='visible' 时建议给出，避免滚动条跳动 */
  minHeight?: number;
}

/** 组件级懒加载失败兜底：单个图表/编辑器加载失败不能拖垮整个页面 */
class LazyLoadBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error("[LazyLoad] 模块加载失败:", error);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** 浏览器空闲回调（不支持 requestIdleCallback 时退化为 setTimeout） */
function onIdle(cb: () => void, timeout = 2000) {
  const ric = (window as any).requestIdleCallback as
    | ((cb: () => void, opts?: { timeout: number }) => number)
    | undefined;
  if (typeof ric === 'function') {
    const id = ric(cb, { timeout });
    return () => (window as any).cancelIdleCallback?.(id);
  }
  const t = window.setTimeout(cb, 300);
  return () => window.clearTimeout(t);
}

const LazyLoad: React.FC<LazyLoadProps> = ({
  loader,
  fallback = null,
  errorFallback,
  defer = 'idle',
  componentProps,
  style,
  className,
  minHeight,
}) => {
  const [shouldLoad, setShouldLoad] = useState(defer === 'immediate');
  const containerRef = useRef<HTMLDivElement | null>(null);

  // 用 ref 缓存 lazy 组件，避免每次 render 都新建导致重复请求
  const ComponentRef = useRef<React.LazyExoticComponent<ComponentType<any>> | null>(null);
  if (!ComponentRef.current) {
    ComponentRef.current = lazy(loader);
  }
  const Component = ComponentRef.current;

  useEffect(() => {
    if (shouldLoad) return;

    // 1) 浏览器空闲时加载
    if (defer === 'idle') {
      return onIdle(() => setShouldLoad(true));
    }

    // 2) 进入视口（提前 200px）时加载
    if (defer === 'visible') {
      const el = containerRef.current;
      if (!el) return;
      if (typeof IntersectionObserver === 'undefined') {
        return onIdle(() => setShouldLoad(true));
      }
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setShouldLoad(true);
            io.disconnect();
          }
        },
        { rootMargin: '200px' },
      );
      io.observe(el);
      return () => io.disconnect();
    }

    // 3) 用户交互（hover / 点击）时加载
    if (defer === 'interaction') {
      const el = containerRef.current;
      if (!el) return;
      const trigger = () => setShouldLoad(true);
      el.addEventListener('pointerenter', trigger, { once: true });
      el.addEventListener('click', trigger, { once: true });
      return () => {
        el.removeEventListener('pointerenter', trigger);
        el.removeEventListener('click', trigger);
      };
    }
  }, [defer, shouldLoad]);

  const wrapperStyle: React.CSSProperties = {
    ...style,
    ...(minHeight && !shouldLoad ? { minHeight } : null),
  };

  return (
    <div ref={containerRef} className={className} style={wrapperStyle}>
      {shouldLoad ? (
        <LazyLoadBoundary
          fallback={
            errorFallback ?? (
              <div
                style={{
                  minHeight: minHeight || 120,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--semi-color-text-2)",
                  fontSize: 13,
                }}
              >
                模块加载失败，请刷新页面重试
              </div>
            )
          }
        >
          <Suspense fallback={fallback}>{<Component {...componentProps} />}</Suspense>
        </LazyLoadBoundary>
      ) : (
        fallback
      )}
    </div>
  );
};

export default LazyLoad;
