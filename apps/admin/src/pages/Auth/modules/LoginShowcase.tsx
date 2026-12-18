import React, { useRef } from "react";
import { useMediaQuery } from "@/hooks";
import ParticleText from "@/components/ParticleText";
import { useLoopTypewriter } from "./useLoopTypewriter";

/**
 * 登录页左栏：静态品牌展示 + 粒子诗句 + 循环打字副标题
 *
 * 诗句用 ParticleText：几千颗粒子聚成字、停留一会儿再散开，
 * 也就是 adobe.com 引文区那句 "I feel like Adobe allows me to be creatively free…"
 * 的效果（那边是 WebGL，这里是 Canvas 2D，零额外依赖）。
 * 登录页一屏没有滚动，所以用 loop 模式循环聚散。
 */
const APP_TITLE = import.meta.env.VITE_APP_TITLE || "鱼梦工具";

/** 副标题依次打出的能力清单，打完后循环 */
const TYPEWRITER_PHRASES = ["Markdown 卡片创作", "实用工具箱", "文件云存储"];

/** 诗句：毛泽东《忆秦娥·娄山关》 */
const POEM_LINES = ["雄关漫道真如铁，", "而今迈步从头越。"];
const POEM_FROM = "毛泽东《忆秦娥·娄山关》";

const LoginShowcase: React.FC = () => {
  const panelRef = useRef<HTMLElement>(null);
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const typedText = useLoopTypewriter(TYPEWRITER_PHRASES, {
    enabled: !reduceMotion,
  });

  const year = new Date().getFullYear();

  return (
    <section className="lm-showcase" aria-label={`${APP_TITLE} 介绍`} ref={panelRef}>
      <div className="lm-showcase__inner">
        <header className="lm-showcase__head">
          <div className="lm-logo" aria-hidden="true">
            {APP_TITLE.charAt(0)}
          </div>
          <div className="lm-showcase__brand">
            <span className="lm-showcase__brand-name">{APP_TITLE}</span>
            <span className="lm-showcase__brand-tag">Fish Dream</span>
          </div>
        </header>

        <div className="lm-showcase__body">
          <p className="lm-eyebrow">一个多功能网站</p>

          <ParticleText
            as="h1"
            className="lm-poem"
            lines={POEM_LINES}
            mode="loop"
            stage={panelRef}
            hold={5.5}
            idle={1.6}
            duration={1.4}
            scatter={190}
            wind={-90}
            spread={80}
            ambient={0.5}
          />

          <p className="lm-poem__from">—— {POEM_FROM}</p>

          <p
            className="lm-subtitle lm-typewriter"
            aria-label={TYPEWRITER_PHRASES.join("、")}
          >
            <span aria-hidden="true">{typedText}</span>
            <i className="lm-caret" aria-hidden="true" />
          </p>
        </div>

        <p className="lm-showcase__meta">
          © {year} {APP_TITLE}
        </p>
      </div>
    </section>
  );
};

export default LoginShowcase;
