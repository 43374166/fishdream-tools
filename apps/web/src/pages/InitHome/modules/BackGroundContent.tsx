import { Button } from "@douyinfe/semi-ui";
import React, { useRef } from "react";
import { useMouseParallax, useFadeInLeft } from "@/hooks";
import ParticleText from "@/components/ParticleText";
// 跳转路由
import { useNavigate } from "react-router-dom";
import "./index.scss";

/** 诗句：毛泽东《忆秦娥·娄山关》 */
const POEM_LINES = ["雄关漫道真如铁，", "而今迈步从头越。"];
const POEM_FROM = "毛泽东《忆秦娥·娄山关》";

/**
 * 首页首屏
 *
 * 诗句用 ParticleText 的 scroll 模式：几千颗粒子聚成字，往下滚时再散开，
 * 滚回来又会聚拢 —— 也就是 adobe.com 引文区（"I feel like Adobe allows me to be
 * creatively free…"）那段"文字由粒子聚散"的效果。
 */
const BackGroundContent: React.FC = () => {
  const heroRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const eyebrowRef = useRef<HTMLDivElement>(null);
  const fromRef = useRef<HTMLDivElement>(null);
  const descRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useMouseParallax(contentRef);

  useFadeInLeft(eyebrowRef);
  useFadeInLeft(fromRef, { delay: 0.15 });
  useFadeInLeft(descRef, { delay: 0.25 });
  useFadeInLeft(buttonRef, { delay: 0.35 });

  // 背景图URL提取为常量
  const BACKGROUND_IMAGE = "https://cdn.pixabay.com/photo/2020/11/17/07/25/flower-5751611_1280.jpg";

  const toHome = () => {
    navigate("/");
  };
  return (
    <section
      ref={heroRef}
      // 首屏自己就是一整个 section：ScrollTrigger 钉住的就是它，
      // 这样 pin 计算的是普通块级元素的位置，不会被 flex 居中算歪
      className="a h-screen w-full flex items-center justify-center"
    >
      <div
        className="bg-black w-100vw h-screen flex-center"
        style={{
          backgroundImage: `url(${BACKGROUND_IMAGE})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      >
        <div className="absolute w-full h-full bg-black z-0 opacity-30" />
        <div
          ref={contentRef}
          className="ih-copy flex flex-col z-10 justify-center"
        >
          <div ref={eyebrowRef}>
            <p className="ih-eyebrow">一个多功能网站</p>
          </div>

          <ParticleText
            as="h1"
            className="ih-poem"
            lines={POEM_LINES}
            mode="scroll"
            stage={heroRef}
            trigger={heroRef}
            // 和 adobe 一样先把首屏钉在视口里，粒子才有足够滚动距离炸开/聚拢
            pin
            pinSpacing={false}
            scrollStart="top top"
            scrollEnd="+=60%"
            scatter={320}
            wind={-90}
            spread={60}
            ambient={0.6}
          />

          <div ref={fromRef}>
            <p className="ih-poem-from">—— {POEM_FROM}</p>
          </div>

          <div ref={descRef}>
            <p className="ih-desc">
              一个集成了多种实用功能的现代化网站，为您提供便捷的服务体验...
            </p>
          </div>

          <div ref={buttonRef}>
            <Button className="w-100px" theme="solid" onClick={toHome}>点击开始</Button>
          </div>

          <div className="box" data-props-for="pointer-local">
            <div className="dot"></div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default BackGroundContent;
