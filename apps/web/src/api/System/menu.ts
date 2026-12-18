import { request } from "@/utils/request";

/** 获取菜单列表 */
export function fetchGetMenuList() {
  return request<Api.System.MenuList>({
    url: '/system/get-menu-list',
    method: 'get',
  });
}

// 添加菜单
export function fetchAddMenu(data: Api.System.MenuOperateParams) {
  return request<boolean>({
    url: '/system/add-menu',
    method: 'post',
    data
  });
}

/** 修改菜单 */
export function fetchEditMenu(data: Api.System.MenuOperateParams) {
  return request<boolean>({
    url: '/system/edit-menu',
    method: 'put',
    data
  });
}

/**
 * 删除菜单
 *
 * 后端是**级联删除**：会连同全部后代菜单一起删掉，并清理 sys_role_menu 映射，
 * 返回体里的 deleted_ids 就是「自身 + 全部后代」的 ID 列表（可用于提示影响范围）。
 */
export function fetchDeleteMenu(id?: CommonType.IdType) {
  return request<Api.System.MenuDeleteResult>({
    url: '/system/delete-menu',
    method: 'delete',
    params: {
      id
    }
  });
}

/** 获取菜单列表 */
export function fetchGetRoutes() {
  return request<Api.System.MenuList>({
    url: '/system/get-routes',
    method: 'get'
  });
}

/** 获取菜单列表 */
export function fetchGetUserRoutes() {
  return request<Api.System.MenuList>({
    url: '/system/user/getRoutes',
    method: 'get'
  });
}
