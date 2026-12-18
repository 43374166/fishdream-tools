import { request } from '@/utils/request';

export const fetchQQLoginSettings = () =>
  request<Api.QQLogin.Settings>({
    url: '/auth/qq/admin/settings',
    method: 'get',
  });

export const saveQQLoginSettings = (data: Api.QQLogin.UpdateSettings) =>
  request<Api.QQLogin.Settings>({
    url: '/auth/qq/admin/settings',
    method: 'put',
    data,
  });
