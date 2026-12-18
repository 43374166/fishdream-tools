import { useCallback, useEffect, useRef, useState } from "react";
import { fetchGetNotificationUnreadCount } from "@/api/System";

/** 未读数轮询间隔：60 秒。太频繁会给 1Mbps 小水管添堵，太慢则失去「实时」感。 */
const POLL_INTERVAL = 60_000;

/**
 * 站内通知未读数。
 *
 * - 挂载时拉一次，之后每 60 秒轮询；
 * - 窗口重新获得焦点时立刻刷新（切回标签页能看到最新未读）；
 * - 提供 refresh() 供面板在已读 / 清空后主动刷新。
 */
export function useNotificationUnread(enabled = true) {
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const aliveRef = useRef(true);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    const { data, error } = await fetchGetNotificationUnreadCount();
    if (!aliveRef.current) return;
    setLoading(false);
    if (error || !data) return;
    setCount(Number(data.count) || 0);
  }, [enabled]);

  useEffect(() => {
    aliveRef.current = true;
    if (!enabled) return undefined;

    refresh();
    const timer = window.setInterval(refresh, POLL_INTERVAL);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);

    return () => {
      aliveRef.current = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled, refresh]);

  return { count, loading, refresh, setCount };
}
