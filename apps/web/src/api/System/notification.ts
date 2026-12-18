import { request } from "@/utils/request";

/** 当前用户的通知列表 */
export function fetchGetMyNotifications(params?: Api.System.NotificationSearchParams) {
  return request<Api.System.NotificationList>({
    url: "/system/my-notifications",
    method: "get",
    params
  });
}

/** 当前用户未读通知数 */
export function fetchGetNotificationUnreadCount() {
  return request<{ count: number }>({
    url: "/system/my-notifications/unread-count",
    method: "get"
  });
}

/** 批量标记已读 */
export function fetchMarkNotificationsRead(ids: CommonType.IdType[]) {
  return request<null>({
    url: "/system/my-notifications/read",
    method: "post",
    data: { ids }
  });
}

/** 全部标记已读 */
export function fetchMarkAllNotificationsRead() {
  return request<null>({
    url: "/system/my-notifications/read-all",
    method: "post"
  });
}

/** 批量隐藏（清空所选） */
export function fetchHideNotifications(ids: CommonType.IdType[]) {
  return request<null>({
    url: "/system/my-notifications/hide",
    method: "post",
    data: { ids }
  });
}

/** 清空当前用户全部通知 */
export function fetchHideAllNotifications() {
  return request<null>({
    url: "/system/my-notifications/hide-all",
    method: "post"
  });
}

/** 后台发布通知（系统公告） */
export function fetchCreateNotification(data: {
  title: string;
  content?: string;
  type?: string;
  level?: string;
  link?: string;
}) {
  return request<Api.System.Notification>({
    url: "/system/notifications",
    method: "post",
    data
  });
}

/** 后台删除通知 */
export function fetchDeleteNotification(id: CommonType.IdType) {
  return request<null>({
    url: `/system/notifications/${id}`,
    method: "delete"
  });
}
