import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Button, Empty, Popconfirm, Spin, Tag, Toast, Typography } from "@douyinfe/semi-ui";
import {
  IconCart,
  IconComment,
  IconLock,
  IconRefresh,
  IconServer,
} from "@douyinfe/semi-icons";
import { useNavigate } from "react-router-dom";
import {
  fetchGetMyNotifications,
  fetchHideAllNotifications,
  fetchMarkAllNotificationsRead,
  fetchMarkNotificationsRead,
} from "@/api/System";
import { useDict } from "@/hooks/useDict";
import { useI18n } from "@/utils/i18n";
import { tDict } from "@/utils/dictI18n";

const { Text, Paragraph } = Typography;

/** 每页条数：面板只展示最近一页，多了走「加载更多」。 */
const PAGE_SIZE = 12;

/** 类型兜底元信息：字典没配或接口返回未知类型时不至于渲染成空白。 */
const TYPE_META: Record<string, { icon: React.ReactNode; color: string; labelKey: string }> = {
  system: { icon: <IconServer />, color: "blue", labelKey: "notification.typeSystem" },
  website: { icon: <IconComment />, color: "green", labelKey: "notification.typeWebsite" },
  order: { icon: <IconCart />, color: "orange", labelKey: "notification.typeOrder" },
  security: { icon: <IconLock />, color: "red", labelKey: "notification.typeSecurity" },
};

const DEFAULT_META = {
  icon: <IconServer />,
  color: "grey",
  labelKey: "notification.typeSystem",
};

interface Props {
  /** 已读 / 清空后通知外层刷新未读角标 */
  onChanged?: () => void;
}

const NotificationPanel: React.FC<Props> = ({ onChanged }) => {
  const { t } = useI18n();
  const navigate = useNavigate();

  // 字典驱动：类型 / 级别的文案与颜色都以后端字典为准
  const { data: typeDict, record: typeRecord } = useDict("sys_notice_type");
  const { data: levelDict, record: levelRecord } = useDict("sys_notice_level");

  const [items, setItems] = useState<Api.System.Notification[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pageNum, setPageNum] = useState(1);

  const typeColor = useMemo(() => {
    const map: Record<string, string> = {};
    typeDict.forEach((item) => {
      if (item.dictValue && item.listClass) map[item.dictValue] = String(item.listClass);
    });
    return map;
  }, [typeDict]);

  const levelColor = useMemo(() => {
    const map: Record<string, string> = {};
    levelDict.forEach((item) => {
      if (item.dictValue && item.listClass) map[item.dictValue] = String(item.listClass);
    });
    return map;
  }, [levelDict]);

  const load = useCallback(async (page: number) => {
    const firstPage = page <= 1;
    if (firstPage) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }
    const { data, error } = await fetchGetMyNotifications({
      pageNum: page,
      pageSize: PAGE_SIZE,
      isRead: "all",
    });
    if (firstPage) {
      setLoading(false);
    } else {
      setLoadingMore(false);
    }

    if (error || !data) {
      setFailed(true);
      return;
    }
    setFailed(false);
    const rows = data.rows ?? [];
    setTotal(Number(data.total) || 0);
    setPageNum(page);
    setItems((prev) => (firstPage ? rows : [...prev, ...rows]));
  }, []);

  useEffect(() => {
    load(1);
  }, [load]);

  const unread = items.filter((item) => Number(item.isRead) !== 1).length;

  const formatTime = (raw: string): string => {
    if (!raw) return "";
    const time = new Date(raw.replace(" ", "T")).getTime();
    if (Number.isNaN(time)) return raw;

    const diff = Date.now() - time;
    const minute = 60 * 1000;
    const hour = 60 * minute;
    const day = 24 * hour;

    if (diff < minute) return t("notification.justNow");
    if (diff < hour) return t("notification.minutesAgo", { count: Math.floor(diff / minute) });
    if (diff < day) return t("notification.hoursAgo", { count: Math.floor(diff / hour) });
    if (diff < day * 7) return t("notification.daysAgo", { count: Math.floor(diff / day) });

    const d = new Date(time);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const markRead = async (item: Api.System.Notification) => {
    if (Number(item.isRead) === 1) return;
    setItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, isRead: 1 } : row))
    );
    const { error } = await fetchMarkNotificationsRead([item.id]);
    if (error) {
      // 失败回滚，避免角标与实际状态长期不一致
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, isRead: 0 } : row))
      );
      return;
    }
    onChanged?.();
  };

  const handleClick = async (item: Api.System.Notification) => {
    await markRead(item);
    if (item.link) {
      navigate(item.link);
    }
  };

  const markAllRead = async () => {
    if (unread === 0) return;
    const { error } = await fetchMarkAllNotificationsRead();
    if (error) return;
    setItems((prev) => prev.map((row) => ({ ...row, isRead: 1 })));
    onChanged?.();
    Toast.success(t("notification.allReadDone"));
  };

  const clearAll = async () => {
    const { error } = await fetchHideAllNotifications();
    if (error) return;
    setItems([]);
    setTotal(0);
    onChanged?.();
    Toast.success(t("notification.clearDone"));
  };

  /**
   * 系统内置通知的标题 / 正文按 bizId 翻译（数据库里存中文，英文界面用 locales 覆盖）；
   * 业务通知（官网留言等）内容来自真实数据，原样展示。
   */
  const localizeNotice = (item: Api.System.Notification) => {
    if (!item.bizId) return { title: item.title, content: item.content };
    const titleKey = `notification.builtin.${item.bizId}.title`;
    const contentKey = `notification.builtin.${item.bizId}.content`;
    const title = t(titleKey);
    const content = t(contentKey);
    return {
      title: title === titleKey ? item.title : title,
      content: content === contentKey ? item.content : content
    };
  };

  return (
    <div className="flex flex-col" style={{ width: 380, maxWidth: "calc(100vw - 32px)" }}>
      {/* 头部 */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-solid border-[var(--semi-color-border)]">
        <div className="flex items-center gap-2">
          <Text strong>{t("notification.title")}</Text>
          {unread > 0 && (
            <Tag size="small" color="red" type="solid">
              {t("notification.unreadCount", { count: unread })}
            </Tag>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            theme="borderless"
            size="small"
            type="primary"
            disabled={unread === 0}
            onClick={markAllRead}
          >
            {t("notification.allRead")}
          </Button>
          <Popconfirm
            title={t("notification.clearConfirm")}
            content={t("notification.clearConfirmContent")}
            position="bottomRight"
            onConfirm={clearAll}
          >
            <Button theme="borderless" size="small" type="danger" disabled={items.length === 0}>
              {t("notification.clear")}
            </Button>
          </Popconfirm>
        </div>
      </div>

      {/* 列表 */}
      <div className="overflow-y-auto" style={{ maxHeight: 420 }}>
        {loading ? (
          <div className="flex justify-center py-10">
            <Spin />
          </div>
        ) : failed ? (
          <div className="flex flex-col items-center gap-2 py-10">
            <Text type="tertiary">{t("notification.loadFailed")}</Text>
            <Button size="small" icon={<IconRefresh />} onClick={() => load(1)}>
              {t("common.retry")}
            </Button>
          </div>
        ) : items.length === 0 ? (
          <Empty description={t("notification.empty")} className="py-10" />
        ) : (
          items.map((item) => {
            const meta = TYPE_META[item.type] ?? DEFAULT_META;
            const typeLabel = tDict(
              "sys_notice_type",
              item.type,
              typeRecord[item.type] || t(meta.labelKey)
            );
            const levelLabel = tDict("sys_notice_level", item.level, levelRecord[item.level]);
            const { title: displayTitle, content: displayContent } = localizeNotice(item);
            const isUnread = Number(item.isRead) !== 1;
            const clickable = Boolean(item.link) || isUnread;

            return (
              <div
                key={item.id}
                onClick={() => clickable && handleClick(item)}
                className={`flex gap-3 px-4 py-3 border-b border-solid border-[var(--semi-color-border)] transition-colors duration-150 ${
                  clickable ? "cursor-pointer hover:bg-[var(--semi-color-fill-0)]" : ""
                } ${isUnread ? "bg-[var(--semi-color-primary-light-default)]" : ""}`}
              >
                <div
                  className="flex items-center justify-center shrink-0 rounded-full"
                  style={{
                    width: 32,
                    height: 32,
                    color: "var(--semi-color-white)",
                    background: `var(--semi-color-${typeColor[item.type] || meta.color})`,
                  }}
                >
                  {meta.icon}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <Text
                      strong={isUnread}
                      ellipsis={{ showTooltip: true }}
                      className={isUnread ? "" : "opacity-70"}
                      style={{ flex: 1, minWidth: 0 }}
                    >
                      {displayTitle}
                    </Text>
                    {isUnread && (
                      <span
                        className="shrink-0 rounded-full"
                        style={{
                          width: 8,
                          height: 8,
                          marginTop: 6,
                          background: "var(--semi-color-danger)",
                        }}
                      />
                    )}
                  </div>

                  {displayContent && (
                    <Paragraph
                      type="tertiary"
                      size="small"
                      ellipsis={{ rows: 2, showTooltip: true }}
                      className="!mb-0 !mt-1"
                    >
                      {displayContent}
                    </Paragraph>
                  )}

                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <Tag size="small" color={(typeColor[item.type] || meta.color) as never}>
                      {typeLabel}
                    </Tag>
                    {levelLabel && item.level !== "info" && (
                      <Tag size="small" color={(levelColor[item.level] || "blue") as never}>
                        {levelLabel}
                      </Tag>
                    )}
                    <Text type="quaternary" size="small">
                      {formatTime(item.createTime)}
                    </Text>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {!loading && !failed && items.length > 0 && items.length < total && (
          <div className="flex justify-center py-2">
            <Button
              theme="borderless"
              size="small"
              loading={loadingMore}
              onClick={() => load(pageNum + 1)}
            >
              {t("notification.loadMore")}
            </Button>
          </div>
        )}
      </div>

      {/* 底部 */}
      <div className="flex items-center justify-between px-4 py-2 border-t border-solid border-[var(--semi-color-border)]">
        <Text type="quaternary" size="small">
          {t("notification.total", { count: total })}
        </Text>
        <Button
          theme="borderless"
          size="small"
          icon={<IconRefresh />}
          loading={loading}
          onClick={() => load(1)}
        >
          {t("notification.refresh")}
        </Button>
      </div>
    </div>
  );
};

export default NotificationPanel;
