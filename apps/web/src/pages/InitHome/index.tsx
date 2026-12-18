import React from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import BackGroundContent from "./modules/BackGroundContent";
import About from "./modules/About";

gsap.registerPlugin(ScrollTrigger);

/**
 * 公开落地页（/home）：首屏 + 关于我们。
 * 首屏的 section 由 BackGroundContent 自己渲染，因为 ScrollTrigger 需要钉住它。
 */
const InitHome: React.FC = () => {
  return (
    <div className="relative">
      <BackGroundContent />

      <section className="bc h-screen w-full flex items-center justify-center" data-props-for="pointer-local">
        <About />
      </section>
    </div>
  );
};

export default InitHome;
