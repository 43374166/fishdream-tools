import { useCallback, useEffect, useState } from "react";
import { Toast } from "@douyinfe/semi-ui";

type Orientation = "portrait" | "landscape";

function currentOrientation(): Orientation {
  if (typeof window === "undefined") return "portrait";
  const type = window.screen?.orientation?.type || "";
  if (type.startsWith("landscape")) return "landscape";
  if (type.startsWith("portrait")) return "portrait";
  return window.innerHeight > window.innerWidth ? "portrait" : "landscape";
}

/**
 * 横竖屏切换。
 *
 * 浏览器只在「全屏 + 支持 Screen Orientation API」时允许锁定方向：
 * - Android Chrome / Edge：全屏后调用 screen.orientation.lock 生效；
 * - iOS Safari：不支持 lock，此时只提示用户手动旋转，不强行旋转容器
 *   （用 CSS transform 旋转会导致点击坐标错位，手机上反而不可用）。
 */
export function useOrientation() {
  const [orientation, setOrientation] = useState<Orientation>(currentOrientation);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    () => typeof document !== "undefined" && Boolean(document.fullscreenElement)
  );

  const sync = useCallback(() => {
    setOrientation(currentOrientation());
    setIsFullscreen(Boolean(document.fullscreenElement));
  }, []);

  useEffect(() => {
    window.addEventListener("orientationchange", sync);
    window.addEventListener("resize", sync);
    document.addEventListener("fullscreenchange", sync);
    return () => {
      window.removeEventListener("orientationchange", sync);
      window.removeEventListener("resize", sync);
      document.removeEventListener("fullscreenchange", sync);
    };
  }, [sync]);

  const supported =
    typeof screen !== "undefined" &&
    Boolean(screen.orientation) &&
    typeof (screen.orientation as any).lock === "function";

  const toggle = useCallback(async () => {
    const target: Orientation =
      currentOrientation() === "portrait" ? "landscape" : "portrait";

    if (!supported) {
      Toast.info("当前浏览器不支持自动切换横竖屏，请手动旋转手机");
      return false;
    }

    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
        // 部分浏览器需要等全屏状态生效后才能 lock
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
      await (screen.orientation as any).lock(target);
      setOrientation(target);
      Toast.success(target === "landscape" ? "已切换横屏" : "已切换竖屏");
      return true;
    } catch {
      Toast.info("无法自动锁定方向，请手动旋转手机");
      return false;
    }
  }, [supported]);

  const exitFullscreen = useCallback(async () => {
    try {
      (screen.orientation as any)?.unlock?.();
      if (document.fullscreenElement) await document.exitFullscreen?.();
    } catch {
      /* 忽略：部分浏览器退出全屏本身就会抛错 */
    }
    sync();
  }, [sync]);

  return {
    orientation,
    isLandscape: orientation === "landscape",
    isFullscreen,
    supported,
    toggle,
    exitFullscreen,
  };
}

export default useOrientation;
