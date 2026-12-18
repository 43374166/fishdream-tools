import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

type TypewriterOptions = {
  texts: string[];               // 要显示的文本数组
  speed?: number;                // 打字速度（字符/秒）
  deleteSpeed?: number;          // 删除速度（字符/秒）
  delay?: number;                // 开始前的延迟（秒）
  pauseBetween?: number;         // 文本间的暂停时间（秒）
  loop?: boolean;                // 是否循环播放
  cursor?: boolean;              // 是否显示光标
  cursorChar?: string;           // 光标字符
  cursorBlinkSpeed?: number;     // 光标闪烁速度（秒）
  onTypingEnd?: () => void;      // 所有文本打字完成回调
};

const useTypewriter = (options: TypewriterOptions) => {
  const {
    texts,
    speed = 50,
    deleteSpeed = 30,
    delay = 0,
    pauseBetween = 1.5,
    loop = false,
    cursor = true,
    cursorChar = '|',
    cursorBlinkSpeed = 0.5,
    onTypingEnd
  } = options;

  const [displayText, setDisplayText] = useState('');
  const textRef = useRef<HTMLSpanElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const currentIndex = useRef(0);
  const isDeleting = useRef(false);

  // 初始化打字机动画
  useEffect(() => {
    if (!texts.length) return;

    const tl = gsap.timeline({
      delay,
      onComplete: () => {
        if (loop) {
          currentIndex.current = 0;
          isDeleting.current = false;
          tl.restart();
        } else {
          onTypingEnd?.();
        }
      }
    });

    const typeText = (text: string, index: number) => {
      const chars = text.split('');
      const duration = chars.length / speed;

      // 打字阶段
      tl.to({}, {
        duration,
        onUpdate: () => {
          const progress = tl.progress();
          const charIndex = Math.floor(progress * duration * speed);
          setDisplayText(text.substring(0, charIndex));
        },
        onComplete: () => {
          if (index < texts.length - 1 || loop) {
            // 暂停后删除
            tl.to({}, {
              duration: pauseBetween,
              onComplete: () => {
                isDeleting.current = true;
                deleteText(text, index);
              }
            });
          }
        }
      });
    };

    const deleteText = (text: string, index: number) => {
      const chars = text.split('');
      const duration = chars.length / deleteSpeed;

      tl.to({}, {
        duration,
        onUpdate: () => {
          const progress = tl.progress();
          const charIndex = chars.length - Math.floor(progress * duration * deleteSpeed);
          setDisplayText(text.substring(0, charIndex));
        },
        onComplete: () => {
          isDeleting.current = false;
          currentIndex.current = (index + 1) % texts.length;
          typeText(texts[currentIndex.current], currentIndex.current);
        }
      });
    };

    // 开始第一个文本
    typeText(texts[0], 0);

    // 光标动画
    if (cursor && cursorRef.current) {
      tl.to(cursorRef.current, {
        opacity: 0,
        duration: cursorBlinkSpeed / 2,
        repeat: -1,
        yoyo: true,
        ease: "power1.inOut"
      }, 0);
    }

    timeline.current = tl;

    return () => {
      tl.kill();
    };
  }, [texts, speed, deleteSpeed, delay, pauseBetween, loop, cursor, cursorChar, cursorBlinkSpeed, onTypingEnd]);

  // 控制动画暂停/继续
  const pause = () => timeline.current?.pause();
  const resume = () => timeline.current?.play();
  const restart = () => {
    currentIndex.current = 0;
    isDeleting.current = false;
    timeline.current?.restart();
  };

  return {
    displayText,
    textRef,
    cursorRef,
    cursorChar,
    isTyping: !timeline.current?.paused(),
    pause,
    resume,
    restart
  };
};

export { useTypewriter };
