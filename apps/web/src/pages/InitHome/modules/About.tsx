import React, { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const About: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const leftItemsRef = useRef<HTMLDivElement>(null);
  const rightItemsRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const statsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      // ========== 1. 中间盒子：从 80% 宽度展开到 100% ==========
      gsap.fromTo(
        boxRef.current,
        {
          width: "80%",
          opacity: 0.6,
          scale: 0.95,
        },
        {
          width: "100%",
          opacity: 1,
          scale: 1,
          ease: "power2.inOut",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 70%",
            end: "center center",
            scrub: 1,
            // markers: true, // 调试时打开
          },
        }
      );

      // ========== 2. 盒子背景色/阴影渐变增强 ==========
      gsap.fromTo(
        boxRef.current,
        {
          boxShadow: "0 0 0 rgba(0,0,0,0)",
        },
        {
          boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
          ease: "none",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 60%",
            end: "center center",
            scrub: 1,
          },
        }
      );

      // ========== 3. 标题区域：从左侧滑入 ==========
      gsap.fromTo(
        titleRef.current,
        {
          x: -80,
          opacity: 0,
        },
        {
          x: 0,
          opacity: 1,
          duration: 1,
          ease: "power3.out",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top 55%",
            toggleActions: "play reverse play reverse",
          },
        }
      );

      // ========== 4. 左侧内容：从左边滑入 ==========
      const leftItems = leftItemsRef.current?.querySelectorAll(".left-item");
      if (leftItems) {
        gsap.fromTo(
          leftItems,
          {
            x: -100,
            opacity: 0,
          },
          {
            x: 0,
            opacity: 1,
            duration: 0.8,
            stagger: 0.2,
            ease: "power3.out",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top 50%",
              toggleActions: "play reverse play reverse",
            },
          }
        );
      }

      // ========== 5. 右侧内容：从右边滑入 ==========
      const rightItems = rightItemsRef.current?.querySelectorAll(".right-item");
      if (rightItems) {
        gsap.fromTo(
          rightItems,
          {
            x: 100,
            opacity: 0,
          },
          {
            x: 0,
            opacity: 1,
            duration: 0.8,
            stagger: 0.2,
            ease: "power3.out",
            scrollTrigger: {
              trigger: sectionRef.current,
              start: "top 50%",
              toggleActions: "play reverse play reverse",
            },
          }
        );
      }

      // ========== 6. 数据统计区：从下方弹入 ==========
      const statItems = statsRef.current?.querySelectorAll(".stat-item");
      if (statItems) {
        gsap.fromTo(
          statItems,
          {
            y: 60,
            opacity: 0,
            scale: 0.8,
          },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.7,
            stagger: 0.15,
            ease: "back.out(1.4)",
            scrollTrigger: {
              trigger: statsRef.current,
              start: "top 80%",
              toggleActions: "play reverse play reverse",
            },
          }
        );
      }

      // ========== 7. 数字滚动效果 ==========
      const statNumbers = statsRef.current?.querySelectorAll(".stat-number");
      if (statNumbers) {
        statNumbers.forEach((el) => {
          const target = el.getAttribute("data-target") || "0";
          const isWan = target.includes("w");
          const isYear = target.includes("年");
          const numValue = parseInt(target.replace(/[^\d]/g, ""));

          const obj = { val: 0 };
          gsap.to(obj, {
            val: numValue,
            duration: 2,
            ease: "power2.out",
            scrollTrigger: {
              trigger: el,
              start: "top 85%",
              once: true,
            },
            onUpdate: () => {
              const current = Math.round(obj.val);
              if (isWan) {
                el.textContent = current + "w";
              } else if (isYear) {
                el.textContent = current + "年";
              } else {
                el.textContent = current.toString();
              }
            },
          });
        });
      }
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative w-full min-h-screen flex items-center justify-center overflow-hidden"
      style={{
        background: "linear-gradient(135deg, #0a0e1a 0%, #1a1a2e 50%, #16213e 100%)",
      }}
    >
      {/* 背景装饰光晕 */}
      <div
        className="absolute rounded-full opacity-20"
        style={{
          width: "500px",
          height: "500px",
          background: "radial-gradient(circle, #00d4ff 0%, transparent 70%)",
          top: "-100px",
          left: "-100px",
          filter: "blur(60px)",
        }}
      />
      <div
        className="absolute rounded-full opacity-15"
        style={{
          width: "400px",
          height: "400px",
          background: "radial-gradient(circle, #7b2cbf 0%, transparent 70%)",
          bottom: "-80px",
          right: "-80px",
          filter: "blur(50px)",
        }}
      />

      {/* 中间盒子：从 80% → 100% 展开 */}
      <div
        ref={boxRef}
        className="relative z-10 rounded-3xl p-12 md:p-16 flex flex-col gap-12"
        style={{
          width: "80%",
          minHeight: "70vh",
          background: "rgba(255,255,255,0.03)",
          backdropFilter: "blur(20px)",
          border: "1px solid rgba(255,255,255,0.08)",
        }}
      >
        {/* 标题区域 */}
        <div ref={titleRef} className="text-center">
          <h2
            className="text-4xl md:text-5xl font-bold mb-4"
            style={{
              background: "linear-gradient(135deg, #00d4ff, #7b2cbf)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
            }}
          >
            关于我们
          </h2>
          <p className="text-gray-400 text-lg max-w-2xl mx-auto">
            星系数科成立于2015年，公司注册资金5000万，总部位于北京，
            在重庆、广州、上海等地设有分支机构
          </p>
        </div>

        {/* 左右分栏内容 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 flex-1">
          {/* 左侧内容 */}
          <div ref={leftItemsRef} className="flex flex-col gap-6">
            <div className="left-item">
              <h3 className="text-xl font-semibold text-white mb-2 flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-cyan-400" />
                公司简介
              </h3>
              <p className="text-gray-400 leading-relaxed">
                我们是一家专注于数字化营销的科技公司，致力于通过人工智能技术
                为品牌提供智慧营销解决方案。
              </p>
            </div>

            <div className="left-item">
              <h3 className="text-xl font-semibold text-white mb-2 flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-cyan-400" />
                核心能力
              </h3>
              <p className="text-gray-400 leading-relaxed">
                短视频直播运营 · AIGC智慧传播 · 社交媒体孵化 · 舆情管理 · 用户运营
              </p>
            </div>

            <div className="left-item">
              <h3 className="text-xl font-semibold text-white mb-2 flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-cyan-400" />
                服务理念
              </h3>
              <p className="text-gray-400 leading-relaxed">
                客户至上，将客户需求置于首位，不断努力提升服务质量和客户满意度。
              </p>
            </div>
          </div>

          {/* 右侧内容 */}
          <div ref={rightItemsRef} className="flex flex-col gap-6">
            <div className="right-item">
              <h3 className="text-xl font-semibold text-white mb-2 flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-purple-400" />
                北京（总部）
              </h3>
              <p className="text-gray-400 leading-relaxed">
                北京建外SOHO东区八号楼
              </p>
            </div>

            <div className="right-item">
              <h3 className="text-xl font-semibold text-white mb-2 flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-purple-400" />
                分支机构
              </h3>
              <p className="text-gray-400 leading-relaxed">
                南京 · 上海 · 重庆 · 广州
              </p>
            </div>

            <div className="right-item">
              <h3 className="text-xl font-semibold text-white mb-2 flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-purple-400" />
                联系方式
              </h3>
              <p className="text-gray-400 leading-relaxed">
                电话：010-83141096<br />
                邮箱：bbig@bbig-epc.cn
              </p>
            </div>
          </div>
        </div>

        {/* 数据统计区 */}
        <div
          ref={statsRef}
          className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-8 border-t border-white/10"
        >
          <div className="stat-item text-center">
            <div
              className="stat-number text-4xl font-bold text-cyan-400"
              data-target="2015年"
            >
              0
            </div>
            <div className="text-gray-500 text-sm mt-1">注册成立</div>
          </div>
          <div className="stat-item text-center">
            <div
              className="stat-number text-4xl font-bold text-cyan-400"
              data-target="5000w"
            >
              0
            </div>
            <div className="text-gray-500 text-sm mt-1">注册资金</div>
          </div>
          <div className="stat-item text-center">
            <div
              className="stat-number text-4xl font-bold text-purple-400"
              data-target="100+"
            >
              0
            </div>
            <div className="text-gray-500 text-sm mt-1">服务企业</div>
          </div>
          <div className="stat-item text-center">
            <div
              className="stat-number text-4xl font-bold text-purple-400"
              data-target="5"
            >
              0
            </div>
            <div className="text-gray-500 text-sm mt-1">遍布全国地区</div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default About;
