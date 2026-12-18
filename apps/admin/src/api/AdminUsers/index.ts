import { request } from '@/utils/request';

export const fetchAdminUsers = (params: Api.AdminUsers.SearchParams) =>
  request<Api.AdminUsers.Result>({
    url: '/system/admin/users',
    method: 'get',
    params,
  });

export const fetchAdminUserDetail = (id: number) =>
  request<Api.AdminUsers.UserDetail>({
    url: `/system/admin/users/${id}`,
    method: 'get',
  });

export const updateAdminUserStatus = (
  id: number,
  data: Api.AdminUsers.UpdateStatusRequest
) =>
  request<Api.AdminUsers.UserDetail>({
    url: `/system/admin/users/${id}/status`,
    method: 'put',
    data,
  });
