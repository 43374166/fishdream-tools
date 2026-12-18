import { useEffect, useState } from 'react';

type TypingTextOptions = {
  /** 每个字符的打字间隔（毫秒） */
  speed?: number;
  /** 开始打字前的延迟（毫秒） */
  delay?: number;
  /**
   * 是否执行打字动画。
   * 传 false（例如系统开启了「减弱动态效果」）时直接展示完整文本。
   */
  enabled?: boolean;
};

/**
 * 逐字打字效果。
 *
 * 为什么不复用 `@/hooks` 里的 useTypewriter：
 * 那个实现把「光标闪烁」这个 repeat: -1 的补间也塞进了同一条时间线，
 * 再靠 `timeline.progress()` 反推字符下标；无限循环的子补间会让整条时间线的
 * 总时长趋于无穷，progress 恒等于 0，打字就停在第 0 个字符。
 * 这里用纯 setTimeout 递归实现，行为可预期，也便于在减弱动效时一键关闭。
 */
export function useTypingText(text: string, options: TypingTextOptions = {}) {
  const { speed = 52, delay = 360, enabled = true } = options;
  const [displayText, setDisplayText] = useState(enabled ? '' : text);
  const [isDone, setIsDone] = useState(!enabled);

  useEffect(() => {
    if (!enabled || !text) {
      setDisplayText(text);
      setIsDone(true);
      return;
    }

    setDisplayText('');
    setIsDone(false);

    let index = 0;
    let timer = 0;

    const step = () => {
      index += 1;
      setDisplayText(text.slice(0, index));

      if (index >= text.length) {
        setIsDone(true);
        return;
      }

      timer = window.setTimeout(step, speed);
    };

    timer = window.setTimeout(step, delay);

    return () => window.clearTimeout(timer);
  }, [text, speed, delay, enabled]);

  return { displayText, isDone };
}
