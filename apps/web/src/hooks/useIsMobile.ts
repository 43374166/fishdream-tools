import { useState, useEffect } from 'react';

export const useMobileDetect = (breakpoint = 400) => {
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < breakpoint : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkIsMobile = () => window.innerWidth < breakpoint;

    const handleResize = () => {
      setIsMobile(checkIsMobile());
    };

    // 立即设置一次
    setIsMobile(checkIsMobile());

    window.addEventListener('resize', handleResize);

    return () => window.removeEventListener('resize', handleResize);
  }, [breakpoint]);

  return {
    isMobile,
    isPC: !isMobile
  };
};

/**
 * 纺织订单模块统一使用的移动端断点（900px）。
 *
 * 用 matchMedia 而不是 resize + innerWidth：横竖屏切换时也能稳定命中，
 * 同时不会在每次窗口尺寸变化时重复触发 React 更新。
 *
 * 默认导出是为了让页面直接 `import useIsMobile from "@/hooks/useIsMobile"`，
 * 与原有的 `useMobileDetect` 命名导出互不影响。
 */
export default function useIsMobile(breakpoint = 900) {
  const query = `(max-width: ${breakpoint}px)`;
  const getMatch = () =>
    typeof window !== "undefined" && window.matchMedia(query).matches;
  const [isMobile, setIsMobile] = useState<boolean>(getMatch);

  useEffect(() => {
    const mql = window.matchMedia(query);
    const handleChange = () => setIsMobile(mql.matches);
    handleChange();
    if (mql.addEventListener) {
      mql.addEventListener("change", handleChange);
      return () => mql.removeEventListener("change", handleChange);
    }
    mql.addListener(handleChange);
    return () => mql.removeListener(handleChange);
  }, [query]);

  return isMobile;
}
