import { request } from "@/utils/request";

/**
 * 查询广告列表（后台分页）
 *
 * 后端：GET /ad/manage/list（需要 ad:manage:* 权限）
 */
export function fetchGetAdList(params: Api.Ad.AdSearchParams) {
  return request<Api.Ad.AdList>({
    url: "/ad/manage/list",
    method: "get",
    params,
  });
}

/**
 * 查询单条广告详情
 */
export function fetchGetAdDetail(id: CommonType.IdType) {
  return request<Api.Ad.AdItem>({
    url: "/ad/manage/detail/" + id,
    method: "get",
  });
}

/**
 * 新增广告
 */
export function fetchAddAd(data: Api.Ad.AdOperateParams) {
  return request<Api.Ad.AdItem>({
    url: "/ad/manage/create",
    method: "post",
    data,
  });
}

/**
 * 修改广告
 */
export function fetchUpdateAd(id: CommonType.IdType, data: Api.Ad.AdOperateParams) {
  return request<null>({
    url: "/ad/manage/update/" + id,
    method: "put",
    data,
  });
}

/**
 * 启用 / 停用广告
 */
export function fetchUpdateAdStatus(id: CommonType.IdType, status: number) {
  const data: Api.Ad.AdStatusParams = { status };
  return request<null>({
    url: "/ad/manage/status/" + id,
    method: "put",
    data,
  });
}

/**
 * 删除广告
 */
export function fetchDeleteAd(id: CommonType.IdType) {
  return request<null>({
    url: "/ad/manage/delete/" + id,
    method: "delete",
  });
}

/**
 * 查询广告位选项（后端白名单，后台下拉框与筛选共用）
 */
export function fetchGetAdPositions() {
  return request<{ options: Api.Ad.AdPositionOption[] }>({
    url: "/ad/manage/positions",
    method: "get",
  });
}
