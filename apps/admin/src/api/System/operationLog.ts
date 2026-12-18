import { request } from "@/utils/request";

/** 操作日志列表（分页 + 筛选） */
export function fetchGetOperationLogList(params?: Api.System.OperationLogSearchParams) {
  return request<Api.System.OperationLogList>({
    url: "/system/operation-log/list",
    method: "get",
    params
  });
}

/** 操作日志详情 */
export function fetchGetOperationLogDetail(id: CommonType.IdType) {
  return request<Api.System.OperationLog>({
    url: `/system/operation-log/${id}`,
    method: "get"
  });
}

/** 批量删除操作日志 */
export function fetchDeleteOperationLogs(ids: CommonType.IdType[]) {
  return request<{ deleted: number }>({
    url: "/system/operation-log/delete",
    method: "post",
    data: { ids }
  });
}

/** 清空操作日志（before 可选：只删该时间之前的） */
export function fetchClearOperationLogs(before?: string) {
  return request<{ deleted: number }>({
    url: "/system/operation-log/clear",
    method: "post",
    data: before ? { before } : {}
  });
}
