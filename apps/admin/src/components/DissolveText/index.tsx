import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import "./index.scss";

gsap.registerPlugin(ScrollTrigger);

/**
 * 文字消散（Dissolve）组件
 *
 * 灵感来自 adobe.com 首屏：`.hub-hero-header` 用 CSS 滚动驱动动画
 * （`view-timeline-name: --hub-hero` + `animation-timeline: --hub-hero` +
 * `animation-range: contain 0% contain 100%`）在滚动的头 10% 里把标题从
 * `opacity: 1` 淡到 0，同时上移 15%，于是文字看起来"被吹散"。
 *
 * 这里把整块淡出拆到**每一个字**上，并且让每个字的启动时刻、漂移方向、
 * 旋转角度、模糊程度都不一样（stagger + random + 每字独立随机参数），
 * 也就是所谓的"错落开"。
 *
 * 三种模式：
 *  · enter  —— 进场：从消散态逐字聚拢（一次性）
 *  · scroll —— 滚动：随页面滚动逐字消散，往回滚再聚拢（对齐 Adobe 的做法）
 *  · loop   —— 循环：聚拢 → 停留 → 消散 → 停留 → 聚拢（适合没有滚动的整屏页面）
 *
 * 之所以用 GSAP 而不是纯 CSS `animation-timeline`：Safari / 旧版浏览器不支持
 * scroll-driven animations，GSAP + ScrollTrigger 全平台表现一致。
 */
export type DissolveTextMode = "enter" | "scroll" | "loop";

export interface DissolveTextProps {
  /** 文本内容，一行一个元素（诗句建议拆成两行，天然换行） */
  lines: string[];
  /** 外层标签，默认 h1 */
  as?: React.ElementType;
  /** 动效模式，默认 enter */
  mode?: DissolveTextMode;
  /** 相邻两个字符启动的时间差（秒）：越大越"错落" */
  stagger?: number;
  /** 单个字符消散 / 聚拢的时长（秒） */
  duration?: number;
  /** 消散时的最大模糊半径（px） */
  blur?: number;
  /** 消散时的最大漂移距离（px） */
  drift?: number;
  className?: string;
  lineClassName?: string;
  charClassName?: string;
  /** mode="scroll"：滚动锚点元素，默认用文字自身 */
  trigger?: React.RefObject<HTMLElement | null>;
  /** mode="scroll"：ScrollTrigger 起始位置 */
  scrollStart?: string;
  /** mode="scroll"：ScrollTrigger 结束位置 */
  scrollEnd?: string;
  /** mode="scroll"：scrub 平滑系数（秒），0 表示无平滑 */
  scrub?: number;
  /** mode="scroll"：把触发元素钉在视口里再消散（adobe 首屏就是固定住标题淡出的） */
  pin?: boolean;
  /** mode="scroll" 且 pin 时：是否在钉住的位置补上滚动占位（默认 true） */
  pinSpacing?: boolean;
  /** mode="loop"：文字聚拢后停留多久（秒） */
  hold?: number;
  /** mode="loop"：文字完全消散后停留多久（秒） */
  idle?: number;
  /** mode="loop"：输入框聚焦时暂停，避免登录页打字时标题一直闪 */
  pauseOnInput?: boolean;
}

/** 系统是否要求减少动态效果 */
const isReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 稳定的伪随机（0~1）：同一个字的漂移方向在每次刷新、每次 re-render 后都一致，
 * 既有"错落"的随机感，又不会每次重排就换一个花样。
 */
const hash = (index: number, salt: number) => {
  const value = Math.sin((index + 1) * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

const DissolveText: React.FC<DissolveTextProps> = ({
  lines,
  as,
  mode = "enter",
  stagger = 0.05,
  duration = 0.9,
  blur = 10,
  drift = 26,
  className,
  lineClassName,
  charClassName,
  trigger,
  scrollStart = "top top",
  scrollEnd = "+=70%",
  scrub = 0.6,
  pin = false,
  pinSpacing = true,
  hold = 5,
  idle = 1.6,
  pauseOnInput = true,
}) => {
  const rootRef = useRef<HTMLElement>(null);
  // 只在挂载时判定一次，避免动画跑一半被系统偏好打断
  const [reduced] = useState(isReducedMotion);

  const textKey = lines.join("");

  // 进场模式需要"先藏后现"，layout effect 在浏览器绘制前就把字压到暗处，
  // 避免首帧闪一下完整文字再跳到消散态。
  useLayoutEffect(() => {
    if (reduced || mode !== "enter" || !rootRef.current) return;
    gsap.set(rootRef.current.querySelectorAll(".dt-char"), { opacity: 0 });
  }, [mode, reduced, textKey]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || reduced) return;

    const chars = gsap.utils.toArray<HTMLElement>(
      root.querySelectorAll(".dt-char")
    );
    if (!chars.length) return;

    /**
     * 第 i 个字的消散终点：每个字的方向 / 角度 / 缩放 / 模糊都不同，
     * 再叠加上 stagger 的时间差，整行字就是"散开"的，而不是整块淡出。
     */
    const spreadState = (i: number) => {
      const side = hash(i, 1) - 0.5;
      return {
        // 横向左右乱飘
        x: side * drift,
        // 整体往上飘（像被风带走），幅度再按字随机
        y: -(drift * 0.5 + hash(i, 2) * drift * 0.9),
        rotate: (hash(i, 3) - 0.5) * 18,
        // 略微涨大再淡出：像墨迹在纸上化开，而不是简单缩小消失
        scale: 0.9 + hash(i, 4) * 0.3,
        filter: `blur(${(0.45 + hash(i, 5) * 0.55) * blur}px)`,
      };
    };

    /** 消散终点（函数值 → 每个字一套参数） */
    const spreadVars = (): gsap.TweenVars => ({
      x: (i: number) => spreadState(i).x,
      y: (i: number) => spreadState(i).y,
      rotate: (i: number) => spreadState(i).rotate,
      scale: (i: number) => spreadState(i).scale,
      filter: (i: number) => spreadState(i).filter,
      opacity: 0,
    });

    /** 聚拢终点：回到原位、清晰可见 */
    const gatheredVars: gsap.TweenVars = {
      x: 0,
      y: 0,
      rotate: 0,
      scale: 1,
      filter: "blur(0px)",
      opacity: 1,
    };

    /** 时间上的错落：each 控制密度，from: random 让先后顺序也是乱的 */
    const scatter = { each: stagger, from: "random" as const };

    /**
     * 消散用 power2.in：先"停留"、最后才迅速蒸发。
     * 这样一整句中段还看得清，不会东缺一个西缺一个，
     * 但收尾那一下字是"没收"掉的，不是慢慢半透明。
     */
    const SPREAD_EASE = "power2.in";

    const ctx = gsap.context(() => {
      if (mode === "scroll") {
        // 与 Adobe 一致：滚动进度直接当动画进度，往回滚会自动聚拢
        const triggerEl = trigger?.current ?? root;
        gsap
          .timeline({
            scrollTrigger: {
              trigger: triggerEl,
              start: scrollStart,
              end: scrollEnd,
              scrub,
              invalidateOnRefresh: true,
              pin: pin ? triggerEl : undefined,
              pinSpacing: pin ? pinSpacing : undefined,
              // 用 transform 而不是 fixed 来实现"钉住"：
              // fixed 版会把元素挪成 position: fixed 并把 left 一起写死，
              // 在本站（100vw 满屏 + 有滚动条）会算出 -24px 的横向偏移，
              // 整块内容跟着左移，窄屏上标题直接被切掉。
              pinType: pin ? "transform" : undefined,
              anticipatePin: pin ? 1 : 0,
            },
          })
          .to(chars, {
            ...spreadVars(),
            duration,
            ease: SPREAD_EASE,
            stagger: scatter,
          });
        return;
      }

      if (mode === "enter") {
        gsap.fromTo(chars, spreadVars(), {
          ...gatheredVars,
          duration,
          ease: "power2.out",
          stagger: scatter,
        });
        return;
      }

      // mode === "loop"：文字先完整停留，再逐字消散，歇一下逐字聚拢，无限循环
      const timeline = gsap.timeline({ repeat: -1 });
      timeline
        .to(chars, {
          ...spreadVars(),
          duration,
          ease: SPREAD_EASE,
          stagger: scatter,
        }, hold)
        .to(chars, {
          ...gatheredVars,
          duration: duration * 1.15,
          ease: "power2.out",
          stagger: { each: stagger * 0.85, from: "random" },
        }, `+=${idle}`);

      // 用户在表单里打字时先别动，登录页不至于分心
      if (!pauseOnInput) return;

      const isFormFocused = () => {
        const el = document.activeElement as HTMLElement | null;
        return !!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
      };

      const onFocusIn = (event: FocusEvent) => {
        const el = event.target as HTMLElement | null;
        if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) {
          timeline.pause();
        }
      };
      const onFocusOut = () => {
        // 焦点在两个输入框之间移动时，先等一拍再判断是否真的离开了表单
        window.setTimeout(() => {
          if (!document.hidden && !isFormFocused()) timeline.resume();
        }, 0);
      };
      const onVisibility = () => {
        if (document.hidden) timeline.pause();
        else if (!isFormFocused()) timeline.resume();
      };

      document.addEventListener("focusin", onFocusIn);
      document.addEventListener("focusout", onFocusOut);
      document.addEventListener("visibilitychange", onVisibility);

      return () => {
        document.removeEventListener("focusin", onFocusIn);
        document.removeEventListener("focusout", onFocusOut);
        document.removeEventListener("visibilitychange", onVisibility);
      };
    }, root);

    return () => ctx.revert();
  }, [
    mode,
    reduced,
    textKey,
    stagger,
    duration,
    blur,
    drift,
    trigger,
    scrollStart,
    scrollEnd,
    scrub,
    pin,
    pinSpacing,
    hold,
    idle,
    pauseOnInput,
  ]);

  const Tag = (as ?? "h1") as React.ElementType;
  const rootClass = ["dt", className].filter(Boolean).join(" ");
  const lineClass = ["dt__line", lineClassName].filter(Boolean).join(" ");
  const charClass = ["dt-char", "dt__char", charClassName]
    .filter(Boolean)
    .join(" ");

  return (
    <Tag
      ref={rootRef}
      className={rootClass}
      // 视觉上拆成了单字，读屏靠 aria-label 一次读完整句
      aria-label={lines.join("")}
    >
      {lines.map((line, lineIndex) => (
        <span className={lineClass} key={lineIndex} aria-hidden="true">
          {Array.from(line).map((char, charIndex) => (
            <span className={charClass} key={charIndex}>
              {char === " " ? "\u00A0" : char}
            </span>
          ))}
        </span>
      ))}
    </Tag>
  );
};

export default DissolveText;
