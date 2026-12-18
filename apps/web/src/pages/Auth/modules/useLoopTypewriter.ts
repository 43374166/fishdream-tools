import { useEffect, useState } from "react";

type LoopTypewriterOptions = {
  /** 每个字符的打字间隔（毫秒） */
  typeSpeed?: number;
  /** 退格间隔（毫秒） */
  deleteSpeed?: number;
  /** 一行打完后停留多久（毫秒） */
  hold?: number;
  /** 传 false 时不做动画，直接展示全部文案 */
  enabled?: boolean;
};

/**
 * 循环打字机：逐字打出第一句 → 停留 → 退格 → 换下一句，无限重复。
 *
 * 用 setTimeout 递归而不是 GSAP 时间线：这里的循环没有固定总时长，
 * 用 timeline.progress() 反推字符会算不准，纯定时器行为更可控。
 */
export function useLoopTypewriter(
  phrases: string[],
  options: LoopTypewriterOptions = {}
) {
  const { typeSpeed = 72, deleteSpeed = 28, hold = 1800, enabled = true } = options;
  const [text, setText] = useState(enabled ? "" : phrases.join(" · "));

  useEffect(() => {
    if (!enabled || phrases.length === 0) {
      setText(phrases.join(" · "));
      return;
    }

    setText("");

    let phraseIndex = 0;
    let charIndex = 0;
    let deleting = false;
    let timer = 0;

    const tick = () => {
      const phrase = phrases[phraseIndex] ?? "";

      if (!deleting) {
        charIndex += 1;
        setText(phrase.slice(0, charIndex));

        if (charIndex >= phrase.length) {
          deleting = true;
          timer = window.setTimeout(tick, hold);
          return;
        }

        timer = window.setTimeout(tick, typeSpeed);
        return;
      }

      charIndex -= 1;
      setText(phrase.slice(0, Math.max(0, charIndex)));

      if (charIndex <= 0) {
        deleting = false;
        phraseIndex = (phraseIndex + 1) % phrases.length;
        timer = window.setTimeout(tick, 360);
        return;
      }

      timer = window.setTimeout(tick, deleteSpeed);
    };

    timer = window.setTimeout(tick, 420);

    return () => window.clearTimeout(timer);
  }, [phrases, enabled, typeSpeed, deleteSpeed, hold]);

  return text;
}
