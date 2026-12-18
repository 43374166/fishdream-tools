import { request } from "@/utils/request";

/**
 * 查询反馈意见列表
 */
export function fetchGetWebsiteMessageList(params: Api.Website.WebsiteMessageSearchParams) {
  return request<Api.Website.WebsiteMessageList>({
    url: "/website/message/list",
    method: "get",
    params,
  });
}

/**
 * 查询反馈详情
 */
export function fetchGetWebsiteMessageDetail(id: CommonType.IdType) {
  return request<Api.Website.WebsiteMessage>({
    url: "/website/message/" + id,
    method: "get",
  });
}

/**
 * 更新反馈处理状态（可同时填写处理备注）
 */
export function fetchUpdateWebsiteMessageStatus(
  id: CommonType.IdType,
  data: Api.Website.WebsiteMessageStatusParams
) {
  return request<null>({
    url: "/website/message/" + id + "/status",
    method: "put",
    data,
  });
}

/**
 * 删除反馈
 */
export function fetchDeleteWebsiteMessage(id: CommonType.IdType) {
  return request<null>({
    url: "/website/message/" + id,
    method: "delete",
  });
}

/**
 * 查询待处理反馈数量
 */
export function fetchGetWebsiteMessageUnreadCount() {
  return request<Api.Website.WebsiteMessageUnreadCount>({
    url: "/website/message/unread-count",
    method: "get",
  });
}
