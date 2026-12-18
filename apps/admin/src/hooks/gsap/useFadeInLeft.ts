import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 *
 * @param contentRef 要执行动画的元素
 * @param options 动画配置项
 */
const useFadeInLeft = (contentRef: React.RefObject<HTMLElement>, options?: {
  duration?: number;
  delay?: number;
  distance?: number;
  ease?: string;
}) => {
  useEffect(() => {
    if (!contentRef.current) return;

    const element = contentRef.current;

    // 设置默认值和合并用户选项
    const config = {
      duration: 0.8, // 默认持续时间
      delay: 0, // 默认延迟
      distance: 50, // 默认距离
      ease: "power2.out",
      ...options
    };

    // 初始状态
    gsap.set(element, {
      opacity: 0,
      x: -config.distance
    });

    // 动画效果
    gsap.to(element, {
      scrollTrigger: {
        trigger: element,
        start: "top 90%",
        toggleActions: "restart reverse restart none"
      },
      opacity: 1,
      x: 0,
      duration: config.duration,
      delay: config.delay,
      ease: config.ease
    });

    // 清理函数
    return () => {
      gsap.killTweensOf(element);
    };
  }, [contentRef, options?.duration, options?.delay, options?.distance, options?.ease]);
};

export { useFadeInLeft }
