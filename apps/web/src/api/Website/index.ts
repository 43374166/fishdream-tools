import { request } from "@/utils/request";

/**
 * 查询官网留言列表
 */
export function fetchGetWebsiteMessageList(params: Api.Website.WebsiteMessageSearchParams) {
  return request<Api.Website.WebsiteMessageList>({
    url: "/website/message/list",
    method: "get",
    params,
  });
}

/**
 * 查询官网留言详情
 */
export function fetchGetWebsiteMessageDetail(id: CommonType.IdType) {
  return request<Api.Website.WebsiteMessage>({
    url: "/website/message/" + id,
    method: "get",
  });
}

/**
 * 更新留言状态（可同时填写跟进备注）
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
 * 删除官网留言
 */
export function fetchDeleteWebsiteMessage(id: CommonType.IdType) {
  return request<null>({
    url: "/website/message/" + id,
    method: "delete",
  });
}

/**
 * 查询待跟进留言数量
 */
export function fetchGetWebsiteMessageUnreadCount() {
  return request<Api.Website.WebsiteMessageUnreadCount>({
    url: "/website/message/unread-count",
    method: "get",
  });
}
