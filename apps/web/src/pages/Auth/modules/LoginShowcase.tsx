import React from "react";

const APP_TITLE = import.meta.env.VITE_APP_TITLE || "鱼梦工具";

const FishLogo: React.FC = () => (
  <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <path
      d="M8.8 31.6c6.5-11.8 19.2-16.8 31.5-13.6 5 1.3 9 4.2 11.9 8.2l7.5-6.5-2.2 11.9 2.2 11.9-7.5-6.5c-2.9 4-6.9 6.9-11.9 8.2-12.3 3.2-25-1.8-31.5-13.6Z"
      fill="currentColor"
    />
    <circle cx="42.5" cy="28.8" r="2.3" fill="var(--lm-logo-eye)" />
    <path
      d="M15.8 39.8c1.7 5.1 5 8.8 10.2 10.9-6 1.3-11.1-.5-15.1-5.3 1.2-2.5 2.9-4.3 4.9-5.6Z"
      fill="currentColor"
      opacity=".86"
    />
  </svg>
);

const LoginShowcase: React.FC = () => {
  return (
    <section className="lm-showcase" aria-label={`${APP_TITLE} 品牌介绍`}>
      <div className="lm-showcase__inner">
        <header className="lm-showcase__head">
          <div className="lm-logo" aria-hidden="true">
            <FishLogo />
          </div>
          <div className="lm-showcase__brand">
            <span className="lm-showcase__brand-name">{APP_TITLE}</span>
            <span className="lm-showcase__brand-tag">FISH DREAM</span>
          </div>
        </header>

        <div className="lm-showcase__body">
          <h1>探索无限可能</h1>
          <p>用工具，让创意更简单</p>
        </div>
      </div>

      <div className="lm-showcase__waves" aria-hidden="true">
        <svg viewBox="0 0 900 360" preserveAspectRatio="none">
          <path
            className="lm-wave lm-wave--back"
            d="M0 156c142-48 266 34 438 12 194-25 286-114 462-48v240H0Z"
          />
          <path
            className="lm-wave lm-wave--mid"
            d="M0 218c152-62 294 44 476-6 186-52 292 4 424-36v184H0Z"
          />
          <path
            className="lm-wave lm-wave--front"
            d="M0 278c150-55 292 24 498-18 194-39 292 6 402-30v130H0Z"
          />
        </svg>
      </div>
    </section>
  );
};

export default LoginShowcase;
