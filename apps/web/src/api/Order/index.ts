import { request } from "@/utils/request";

// 获取工厂订单列表
export function fetchGetFactoryOrderList(params: Api.FactoryOrders.FactoryOrdersSearchParams) {
  return request<Api.FactoryOrders.FactoryOrdersList>({
    url: "/order/get-orders",
    method: "get",
    params,
  });
}

// 添加工厂订单
export function fetchAddFactoryOrder(data: Api.FactoryOrders.FactoryOrdersOperateParams) {
  return request<boolean>({
    url: "/order/add-order",
    method: "post",
    data,
  });
}

// 修改加工厂订单
export function fetchUpdateFactoryOrder(data: Api.FactoryOrders.FactoryOrdersOperateParams) {
  return request<boolean>({
    url: "/order/update-order",
    method: "put",
    data,
  });
}

// 删除加工厂订单
export function fetchDeleteFactoryOrder(orderId: CommonType.IdType) {
  return request<boolean>({
    url: "/order/delete-order",
    method: "delete",
    data: { id: orderId },
  });
}

// 获取工厂订单详情
export function fetchGetFactoryOrderDetail(orderId: CommonType.IdType) {
  return request<Api.FactoryOrders.FactoryOrders>({
    url: `/order/get-order-detail/${orderId}`,
    method: "get",
  });
}
