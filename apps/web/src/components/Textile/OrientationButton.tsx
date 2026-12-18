import { useCallback } from "react";
import useOrientation from "@/hooks/useOrientation";
import { IconRotate } from "@douyinfe/semi-icons";

type Props = {
  className?: string;
  compact?: boolean;
};

/**
 * 横竖屏切换按钮。
 * 单独抽出来是因为「机器监管」和「订单列表」都放了入口，
 * 但只有支持 Screen Orientation API 的浏览器能真正锁定方向。
 */
export default function OrientationButton({ className = "", compact }: Props) {
  const { isLandscape, toggle } = useOrientation();

  const handleClick = useCallback(async () => {
    await toggle();
  }, [toggle]);

  if (compact) {
    return (
      <button
        type="button"
        className={`tx-icon-btn ${className}`}
        onClick={handleClick}
        title={isLandscape ? "切换竖屏" : "切换横屏"}
        aria-label={isLandscape ? "切换竖屏" : "切换横屏"}
      >
        <IconRotate />
      </button>
    );
  }

  return (
    <button type="button" className={`tx-pill-btn ${className}`} onClick={handleClick}>
      <IconRotate />
      <span>{isLandscape ? "竖屏" : "横屏"}</span>
    </button>
  );
}
