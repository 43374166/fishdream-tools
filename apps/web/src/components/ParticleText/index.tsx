import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import "./index.scss";

gsap.registerPlugin(ScrollTrigger);

/**
 * 粒子文字（Particle Text）
 *
 * 目标观感来自 adobe.com globe-gallery 引文区（“I feel like Adobe allows me to be
 * creatively free…”）：静止时是**清晰的字**，滚动/切换的瞬间整片舞台炸成
 * 铺满屏幕、带颜色、有流向的粒子场，再重新聚成字。
 *
 * 和第一版的差别（第一版太"像素画"了）：
 *   1. 静止时用**真实字形**（DOM 文本），粒子只在转场时出现 —— 不再是由圆点拼字；
 *   2. 粒子画在**整个舞台**（首屏 section / 登录页左栏）上，不是文字框里的小方块；
 *   3. 粒子有**颜色**（文字色 + 少量冷/暖/青绿偏色，像 Adobe 那片彩色尘）；
 *   4. 每颗粒子带**弯曲位移**（垂直于风向的摆动），整片尘会像烟一样卷着走；
 *   5. 额外一批**环境尘**：只在转场中段可见，散布在整个舞台里，负责把"场"撑大。
 *
 * 技术仍然是 Canvas 2D、零新依赖；文字像素 → 粒子的采样在离屏 canvas 上做，
 * 排版（字号 clamp / 行高 / 字距 / 对齐）完全交给 CSS 的真实文本。
 */
export type ParticleTextMode = "scroll" | "enter" | "loop";

export interface ParticleTextProps {
  /** 文本内容，一行一个元素（诗句建议拆成两行） */
  lines: string[];
  /** 外层标签，默认 h1 */
  as?: React.ElementType;
  /** 动效模式 */
  mode?: ParticleTextMode;
  className?: string;
  /**
   * 粒子舞台：canvas 会铺满这个元素（首屏 section / 登录页左栏）。
   * 不传则用文字自身所在的父元素。
   */
  stage?: React.RefObject<HTMLElement | null>;
  /** 文字采样步长（CSS px）：越小粒子越细、越多 */
  density?: number;
  /** 粒子数量上限（文字粒子；超出自动稀释） */
  maxParticles?: number;
  /** 环境尘数量占文字粒子的比例（0 = 不要） */
  ambient?: number;
  /** 散开时离家的距离（px） */
  scatter?: number;
  /** 散开方向（度），-90 = 向上 */
  wind?: number;
  /** 方向抖动锥角（度） */
  spread?: number;
  /** 粒子基础半径（px） */
  size?: number;
  /** 聚拢 / 散开时长（秒），enter 与 loop 用 */
  duration?: number;
  /** loop：完全聚拢后停留多久（秒） */
  hold?: number;
  /** loop：完全散开后停留多久（秒） */
  idle?: number;
  /** mode="scroll"：滚动锚点，默认用舞台 */
  trigger?: React.RefObject<HTMLElement | null>;
  scrollStart?: string;
  scrollEnd?: string;
  scrub?: number;
  /** mode="scroll"：把舞台钉在视口里再散开 */
  pin?: boolean;
  pinSpacing?: boolean;
  /** mode="loop"：输入框聚焦时暂停 */
  pauseOnInput?: boolean;
}

const TAU = Math.PI * 2;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const toRad = (deg: number) => (deg * Math.PI) / 180;

const isReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 稳定的伪随机：同样下标每次刷新得到同样的轨迹，不会每次 resize 就换一套 */
const hash = (n: number, salt: number) => {
  const v = Math.sin((n + 1) * 127.1 + salt * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

type RGB = [number, number, number];

const parseRGB = (color: string): RGB => {
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(/[,/\s]+/).filter(Boolean).map(Number);
    return [p[0] || 0, p[1] || 0, p[2] || 0];
  }
  // color(srgb r g b / a)：Chrome 对某些 CSS 变量会返回这种写法
  const m2 = color.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (m2) {
    return [Math.round(+m2[1] * 255), Math.round(+m2[2] * 255), Math.round(+m2[3] * 255)];
  }
  return [255, 255, 255];
};

const mixRGB = (a: RGB, b: RGB, t: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

interface TextParticle {
  /** 家坐标（舞台坐标系） */
  hx: number;
  hy: number;
  /** 飞散后的坐标 */
  sx: number;
  sy: number;
  /** 启动延迟 */
  delay: number;
  /** 半径 */
  r: number;
  /** 弯曲摆动的相位 / 幅度 */
  phase: number;
  curl: number;
  /** 绕着文字中心的切向甩出距离（让整片尘有统一的旋转感） */
  swirl: number;
  /** 颜色下标 */
  ci: number;
}

interface AmbientParticle {
  x: number;
  y: number;
  dx: number;
  dy: number;
  r: number;
  phase: number;
  curl: number;
  ci: number;
  /** 出现进度偏移，让环境尘错峰 */
  delay: number;
}
const ParticleText: React.FC<ParticleTextProps> = ({
  lines,
  as,
  mode = "enter",
  className,
  stage,
  density = 1.3,
  maxParticles = 9000,
  ambient = 0.55,
  scatter = 260,
  wind = -90,
  spread = 70,
  size = 1.1,
  duration = 1.4,
  hold = 5.5,
  idle = 1.6,
  trigger,
  scrollStart = "top top",
  scrollEnd = "+=60%",
  scrub = 0.6,
  pin = false,
  pinSpacing = true,
  pauseOnInput = true,
}) => {
  const rootRef = useRef<HTMLElement>(null);
  const domRef = useRef<HTMLSpanElement>(null);
  const [portalEl, setPortalEl] = useState<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  /** 动画总进度：1 = 完全聚拢，0 = 完全散开 */
  const stateRef = useRef({ p: 1 });
  const textRef = useRef<TextParticle[]>([]);
  const ambientRef = useRef<AmbientParticle[]>([]);
  const colorsRef = useRef<string[]>(["#fff"]);
  const geoRef = useRef({ w: 0, h: 0, dpr: 1 });
  const lastDrawRef = useRef({ p: -1 });
  const textOpacityRef = useRef(1);
  const reducedRef = useRef(isReducedMotion());

  const textKey = lines.join("");

  const build = useCallback(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    const stageEl = portalEl ?? stage?.current ?? root.parentElement ?? root;
    const cs = getComputedStyle(root);
    const fontSize = parseFloat(cs.fontSize) || 32;
    const letterSpacing =
      cs.letterSpacing === "normal" ? 0 : parseFloat(cs.letterSpacing) || 0;
    const weightNum = parseInt(cs.fontWeight, 10);
    const weight = Number.isFinite(weightNum)
      ? Math.round(weightNum / 100) * 100
      : 400;

    const stageRect = stageEl.getBoundingClientRect();
    const ptRect = root.getBoundingClientRect();
    const w = Math.round(stageRect.width);
    const h = Math.round(stageRect.height);
    if (!w || !h) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    geoRef.current = { w, h, dpr };

    // 文字每行的起点（相对舞台）+ 竖直中心，直接量真实（此刻可能被淡出的）文本
    const domLines = root.querySelectorAll<HTMLElement>(".pt__line");
    const boxes = Array.from(domLines).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        x: r.left - stageRect.left,
        y: r.top - stageRect.top,
        w: r.width,
        h: r.height,
      };
    });
    if (!boxes.length) return;

    const off = document.createElement("canvas");
    off.width = canvas.width;
    off.height = canvas.height;
    const octx = off.getContext("2d", { willReadFrequently: true });
    if (!octx) return;
    octx.scale(dpr, dpr);
    octx.font = `${weight} ${fontSize}px ${cs.fontFamily}`;
    octx.fillStyle = "#000";
    octx.textBaseline = "middle";
    octx.textAlign = "left";

    let textWidth = 0;
    lines.forEach((line, i) => {
      const box = boxes[i];
      if (!box) return;
      textWidth = Math.max(textWidth, box.w);
      const y = box.y + box.h / 2 + fontSize * 0.03;
      let x = box.x;
      for (const ch of line) {
        octx.fillText(ch, x, y);
        x += octx.measureText(ch).width + letterSpacing;
      }
    });

    // 调色板：主文字色 + 三种偏色（冷蓝 / 暖橙 / 青绿），粒子随机取，
    // 让尘带一点彩色，而不是纯白噪点。
    const base = parseRGB(cs.color);
    const tints: RGB[] = [
      base,
      mixRGB(base, [96, 156, 255], 0.7),
      mixRGB(base, [255, 176, 92], 0.62),
      mixRGB(base, [104, 240, 190], 0.58),
    ];
    colorsRef.current = tints.map(([r, g, b]) => `rgb(${r}, ${g}, ${b})`);

    // 采样：每 step 个像素取一个点当粒子
    let step = Math.max(1.05, density);
    const sample = (stepCss: number) => {
      const stepDev = Math.max(1, Math.round(stepCss * dpr));
      const data = octx.getImageData(0, 0, off.width, off.height).data;
      const pts: number[] = [];
      for (let py = 0; py < off.height; py += stepDev) {
        const rowOffset = py * off.width;
        for (let px = 0; px < off.width; px += stepDev) {
          if (data[(rowOffset + px) * 4 + 3] > 128) pts.push(px / dpr, py / dpr);
        }
      }
      return pts;
    };

    let points = sample(step);
    for (let guard = 0; guard < 6 && points.length / 2 > maxParticles; guard++) {
      step *= 1.25;
      points = sample(step);
    }

    // 文字粒子
    const particles: TextParticle[] = [];
    for (let i = 0; i < points.length; i += 2) {
      const hx = points[i];
      const hy = points[i + 1];
      const angle = toRad(wind) + (hash(i, 1) - 0.5) * toRad(spread);
      const dist = scatter * (0.3 + hash(i, 2) * 1.15);
      particles.push({
        hx,
        hy,
        sx: hx + Math.cos(angle) * dist,
        sy: hy + Math.sin(angle) * dist,
        delay: hash(i, 3) * 0.5,
        r: size * (0.6 + hash(i, 4) * 0.8),
        phase: hash(i, 5) * TAU,
        curl: (18 + hash(i, 6) * 70) * (hash(i, 7) > 0.5 ? 1 : -1),
        swirl: 36 + hash(i, 22) * 130,
        ci: hash(i, 8) < 0.62 ? 0 : 1 + Math.floor(hash(i, 9) * 3),
      });
    }
    textRef.current = particles;

    // 环境尘：铺满整个舞台，只在转场中段可见 —— 负责把"场"撑大。
    // 一半均匀铺满舞台，一半聚在文字周围并往外飘，避免"满屏星点"太平均。
    const textBox = boxes.reduce(
      (acc, b) => ({
        x0: Math.min(acc.x0, b.x),
        y0: Math.min(acc.y0, b.y),
        x1: Math.max(acc.x1, b.x + b.w),
        y1: Math.max(acc.y1, b.y + b.h),
      }),
      { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
    );
    const tbW = Math.max(1, textBox.x1 - textBox.x0);
    const tbH = Math.max(1, textBox.y1 - textBox.y0);
    const ambCount = Math.round((particles.length || 1200) * ambient);
    const amb: AmbientParticle[] = [];
    for (let i = 0; i < ambCount; i++) {
      const angle = toRad(wind) + (hash(i, 11) - 0.5) * toRad(spread * 1.8);
      const dist = scatter * (0.5 + hash(i, 12) * 1.4);
      const nearText = hash(i, 22) < 0.5;
      amb.push({
        x: nearText
          ? textBox.x0 + (hash(i, 13) - 0.5) * tbW * 2.4
          : hash(i, 13) * w,
        y: nearText
          ? textBox.y0 + (hash(i, 14) - 0.5) * tbH * 3.4
          : hash(i, 14) * h,
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        r: size * (0.3 + hash(i, 15) * 0.9),
        phase: hash(i, 16) * TAU,
        curl: (20 + hash(i, 17) * 90) * (hash(i, 18) > 0.5 ? 1 : -1),
        ci: hash(i, 19) < 0.18 ? 0 : 1 + Math.floor(hash(i, 20) * 3),
        delay: hash(i, 21),
      });
    }
    ambientRef.current = amb;

    lastDrawRef.current.p = -1; // 粒子换了，下一帧必须重画

    if (textWidth > ptRect.width + 1) {
      root.dataset.ptOverflow = `${Math.round(textWidth)}>${Math.round(ptRect.width)}`;
    } else {
      delete root.dataset.ptOverflow;
    }
  }, [density, lines, maxParticles, ambient, scatter, spread, wind, size, stage, portalEl]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    const particles = textRef.current;
    const ambientParticles = ambientRef.current;
    if (!canvas || !ctx || !particles.length) return;

    const p = stateRef.current.p;
    const atRest = p >= 0.995;

    // 真实文字的不透明度：先让清晰的字和飞出去的尘并存（像 Adobe 那样），
    // 到后段字才慢慢褪掉。
    const wantTextOpacity = clamp01((p - 0.2) / 0.5);
    if (Math.abs(wantTextOpacity - textOpacityRef.current) > 0.004) {
      textOpacityRef.current = wantTextOpacity;
      if (domRef.current) domRef.current.style.opacity = String(wantTextOpacity);
    }

    // 静止 + 无变化 → 不画（这时显示的是清晰的真字，CPU 几乎为 0）
    if (atRest && lastDrawRef.current.p >= 0.995) return;
    lastDrawRef.current.p = p;

    const { dpr } = geoRef.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (atRest) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = colorsRef.current;
    // 4 色 × 4 档不透明度，最多 16 次 fill
    const buckets: number[][][] = [[], [], [], []].map(() => [[], [], [], []]);
    const push = (ci: number, alpha: number, x: number, y: number, r: number) => {
      if (alpha <= 0.03) return;
      const ab = Math.min(3, (alpha * 4) | 0);
      buckets[ci][ab].push(x, y, r);
    };

    // 文字整体的中心：切向甩出用它当圆心，整片尘就有了统一的旋涡感
    let cx = 0;
    let cy = 0;
    for (let i = 0; i < particles.length; i += 7) {
      cx += particles[i].hx;
      cy += particles[i].hy;
    }
    const sampled = Math.ceil(particles.length / 7) || 1;
    cx /= sampled;
    cy /= sampled;

    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      const t = clamp01((p - pt.delay) / (1 - pt.delay));
      const e = 1 - Math.pow(1 - t, 3); // 0 = 散开，1 = 归位
      const out = Math.pow(1 - e, 2.2); // 慢起快走：中段字还在、边上先飞
      const dx = pt.hx - cx;
      const dy = pt.hy - cy;
      const len = Math.hypot(dx, dy) || 1;
      // 切向（逆时针）+ 轻微的径向摆动 → 卷着飞，而不是直着弹开
      const tangX = -dy / len;
      const tangY = dx / len;
      const sway = Math.sin(pt.phase + out * 3.1) * pt.curl * out;
      const x = pt.hx + (pt.sx - pt.hx) * out + tangX * pt.swirl * out + sway;
      const y =
        pt.hy +
        (pt.sy - pt.hy) * out +
        tangY * pt.swirl * out +
        Math.cos(pt.phase * 1.3 + out * 2.4) * pt.curl * 0.45 * out;
      // 贴着字的时候是纯文字色，飞远了才带颜色 —— 免得字的边缘像色差
      const ci = out < 0.22 ? 0 : pt.ci;
      // 还贴在原位上的粒子不画满：那部分由清晰的真字负责，
      // 否则"清晰的字 + 同位置的圆点"会糊成一片。字淡出多少，它们才补上多少。
      const nearHome = out < 0.16;
      const alpha = Math.pow(e, 1.5) * (nearHome ? 1 - textOpacityRef.current : 1);
      push(ci, alpha, x, y, pt.r * (1 + out * 0.7));
    }

    // 环境尘：g 从 0→1 时穿过舞台，中段最亮（就是那片"满屏的尘"）
    const g = 1 - p;
    if (ambientParticles.length && g > 0.02 && g < 0.98) {
      const veil = Math.sin(Math.PI * g);
      for (let i = 0; i < ambientParticles.length; i++) {
        const a = ambientParticles[i];
        const k = clamp01((g - a.delay * 0.25) / 0.75);
        const sway = Math.sin(a.phase + k * 4) * a.curl * k;
        const x = a.x + a.dx * k + sway;
        const y = a.y + a.dy * k + Math.cos(a.phase * 1.4 + k * 3) * a.curl * 0.5 * k;
        // 用一层粗糙的"噪声"调制亮度，让尘成团成缕，而不是均匀的雪花
        const clump =
          0.45 +
          0.55 *
            Math.sin(a.x * 0.011 + a.phase) *
            Math.cos(a.y * 0.014 - a.phase * 0.7);
        push(a.ci, veil * 0.62 * (0.35 + 0.65 * Math.sin(Math.PI * k)) * clump, x, y, a.r * (1 + k * 0.6));
      }
    }

    for (let ci = 0; ci < 4; ci++) {
      ctx.fillStyle = colors[ci] ?? colors[0];
      for (let ab = 0; ab < 4; ab++) {
        const arr = buckets[ci][ab];
        if (!arr.length) continue;
        ctx.globalAlpha = (ab + 0.5) / 4;
        ctx.beginPath();
        for (let i = 0; i < arr.length; i += 3) {
          const x = arr[i];
          const y = arr[i + 1];
          const r = arr[i + 2];
          ctx.rect(x - r, y - r, r * 2, r * 2);
        }
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }, []);

  /** 减动效模式：只把清晰文字露出来 */
  const paintStatic = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    stateRef.current.p = 1;
    textOpacityRef.current = 1;
    if (domRef.current) domRef.current.style.opacity = "1";
    if (canvas && ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  // 先把 canvas 挂到"舞台"元素里（portal），它才能铺满整个舞台且不受布局偏移影响
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const el = stage?.current ?? root.parentElement;
    if (!el) return;
    const cs = getComputedStyle(el);
    const restore = cs.position === "static";
    if (restore) el.style.position = "relative";
    setPortalEl(el);
    return () => {
      if (restore) el.style.position = "";
      setPortalEl(null);
    };
  }, [stage]);

  // 建粒子（挂载 / 舞台或文字尺寸变化 / 字体加载 / 主题切换）
  useLayoutEffect(() => {
    if (reducedRef.current) {
      paintStatic();
      return;
    }
    if (!portalEl) return;
    build();

    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => build());
    };
    const ro = new ResizeObserver(schedule);
    if (rootRef.current) ro.observe(rootRef.current);
    ro.observe(portalEl);

    // 深/浅色主题切换会改变文字色，粒子颜色是采样时抓的 → 重建
    const themeObserver = new MutationObserver(schedule);
    for (const target of [document.documentElement, document.body]) {
      themeObserver.observe(target, {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme", "theme"],
      });
    }

    document.fonts?.ready.then(schedule).catch(() => {});
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      themeObserver.disconnect();
    };
  }, [build, paintStatic, portalEl, textKey]);

  // 主循环（canvas 是 portal 渲染的，要等它挂载后再取 context）
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctxRef.current = ctx;

    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      draw();
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      ctxRef.current = null;
    };
  }, [draw, portalEl]);

  // 进度：scroll / enter / loop
  useEffect(() => {
    if (reducedRef.current) return;
    const state = stateRef.current;

    const ctx = gsap.context(() => {
      if (mode === "scroll") {
        const triggerEl = trigger?.current ?? stage?.current ?? rootRef.current;
        if (!triggerEl) return;
        state.p = 1;
        gsap.to(state, {
          p: 0,
          ease: "none",
          scrollTrigger: {
            trigger: triggerEl,
            start: scrollStart,
            end: scrollEnd,
            scrub,
            invalidateOnRefresh: true,
            pin: pin ? triggerEl : undefined,
            pinSpacing: pin ? pinSpacing : undefined,
            // 与文字消散组件同理：本站 fixed 版 pin 会算出横向偏移，用 transform 版
            pinType: pin ? "transform" : undefined,
            anticipatePin: pin ? 1 : 0,
          },
        });
        return;
      }

      if (mode === "enter") {
        state.p = 0;
        gsap.to(state, { p: 1, duration, ease: "power2.out" });
        return;
      }

      // loop：清晰停留 → 炸成尘 → 空一拍 → 聚回
      state.p = 1;
      const timeline = gsap.timeline({ repeat: -1 });
      timeline
        .to(state, { p: 0, duration, ease: "power2.inOut" }, hold)
        .to(state, { p: 1, duration: duration * 1.2, ease: "power2.out" }, `+=${idle}`);

      if (!pauseOnInput) return;

      const isFormFocused = () => {
        const el = document.activeElement as HTMLElement | null;
        return !!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
      };
      const onFocusIn = (event: FocusEvent) => {
        const el = event.target as HTMLElement | null;
        if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) timeline.pause();
      };
      const onFocusOut = () => {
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
    }, rootRef);

    return () => ctx.revert();
  }, [
    mode,
    duration,
    hold,
    idle,
    trigger,
    stage,
    scrollStart,
    scrollEnd,
    scrub,
    pin,
    pinSpacing,
    pauseOnInput,
  ]);

  const Tag = (as ?? "h1") as React.ElementType;

  return (
    <Tag
      ref={rootRef}
      className={["pt", className].filter(Boolean).join(" ")}
      aria-label={lines.join("")}
    >
      {/* canvas 挂到舞台元素里（portal），铺满整个舞台；粒子坐标系 = 舞台坐标系 */}
      {portalEl
        ? createPortal(
            <canvas ref={canvasRef} className="pt__canvas" aria-hidden="true" />,
            portalEl
          )
        : null}
      <span className="pt__dom" aria-hidden="true" ref={domRef}>
        {lines.map((line, i) => (
          <span className="pt__line" key={i}>
            {line}
          </span>
        ))}
      </span>
    </Tag>
  );
};

export default ParticleText;
