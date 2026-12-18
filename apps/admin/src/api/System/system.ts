import { request } from "@/utils/request";

// ==================== 部门管理 API ====================

// 获取部门列表
export function fetchGetDeptList(params: Api.System.DeptSearchParams) {
  return request<Api.System.DeptList>({
    url: "/system/dept/list",
    method: "get",
    params,
  });
}

// 获取部门树形结构
export function fetchGetDeptTree() {
  return request<Api.System.Dept[]>({
    url: "/system/dept/tree",
    method: "get",
  });
}

// 添加部门
export function fetchAddDept(data: Api.System.DeptOperateParams) {
  return request<boolean>({
    url: "/system/dept/add",
    method: "post",
    data,
  });
}

// 编辑部门
export function fetchUpdateDept(data: Api.System.DeptOperateParams) {
  return request<boolean>({
    url: "/system/dept/edit",
    method: "put",
    data,
  });
}

// 删除部门
export function fetchDeleteDept(deptId: CommonType.IdType) {
  return request<boolean>({
    url: `/system/dept/delete/${deptId}`,
    method: "delete",
  });
}

// ==================== 角色管理 API ====================

// 获取角色列表
export function fetchGetRoleList(params: Api.System.RoleSearchParams) {
  return request<Api.System.RoleList>({
    url: "/system/role/list",
    method: "get",
    params,
  });
}

// 添加角色
export function fetchAddRole(data: Api.System.RoleOperateParams) {
  return request<boolean>({
    url: "/system/role/add",
    method: "post",
    data,
  });
}

// 编辑角色
export function fetchUpdateRole(data: Api.System.RoleOperateParams) {
  return request<boolean>({
    url: "/system/role/edit",
    method: "put",
    data,
  });
}

// 删除角色
export function fetchDeleteRole(roleId: CommonType.IdType) {
  return request<boolean>({
    url: `/system/role/delete/${roleId}`,
    method: "delete",
  });
}

// 获取角色菜单权限
export function fetchGetRoleMenus(roleId: CommonType.IdType) {
  return request<any>({
    url: `/system/role/menus/${roleId}`,
    method: "get",
  });
}

// ==================== 用户角色管理 API ====================

// 获取用户角色
export function fetchGetUserRoles(userId: CommonType.IdType) {
  return request<Api.System.Role[]>({
    url: `/system/user/roles/${userId}`,
    method: "get",
  });
}

// 分配用户角色
export function fetchAssignUserRoles(data: { userId: CommonType.IdType; roleId: CommonType.IdType }) {
  return request<boolean>({
    url: "/system/user/roles/assign",
    method: "post",
    data,
  });
}

// 获取所有角色
export function fetchGetAllRoles() {
  return request<Api.System.Role[]>({
    url: "/system/roles/all",
    method: "get",
  });
}

// ==================== 系统用户管理 API ====================

// 获取系统用户列表
export function fetchGetSystemUserList(params: Api.System.SystemUserSearchParams) {
  return request<Api.System.SystemUserList>({
    url: "/system/user/list",
    method: "get",
    params,
  });
}

// 添加系统用户
export function fetchAddSystemUser(data: Api.System.SystemUserOperateParams) {
  return request<boolean>({
    url: "/system/user/add",
    method: "post",
    data,
  });
}

// 编辑系统用户
export function fetchUpdateSystemUser(data: Api.System.SystemUserOperateParams) {
  return request<boolean>({
    url: "/system/user/edit",
    method: "put",
    data,
  });
}

// 删除系统用户
export function fetchDeleteSystemUser(userId: CommonType.IdType) {
  return request<boolean>({
    url: `/system/user/delete/${userId}`,
    method: "delete",
  });
}

// 修改用户密码
export function fetchUpdateSystemUserPassword(data: {id: CommonType.IdType; newPassword: string}) {
  return request<boolean>({
    url: "/system/user/change-password",
    method: "put",
    data,
  });
}
