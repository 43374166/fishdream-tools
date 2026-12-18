import { request } from "@/utils/request";

// 获取包纱智造大屏总览数据（静态模拟，轮询刷新）
export function fetchDashboardOverview() {
  return request<Api.Dashboard.DashboardOverview>({
    url: "/dashboard/overview",
    method: "get",
  });
}
