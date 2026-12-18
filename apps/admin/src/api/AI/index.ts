import { request } from '@/utils/request';

export const fetchAIAdminSettings = () =>
  request<Api.AI.AdminSettings>({
    url: '/ai/admin/settings',
    method: 'get',
  });

export const saveAIAdminSettings = (data: Api.AI.UpdateAdminSettings) =>
  request<Api.AI.AdminSettings>({
    url: '/ai/admin/settings',
    method: 'put',
    data,
  });

export const testAIConnection = () =>
  request<Api.AI.TestConnectionResult>({
    url: '/ai/admin/test',
    method: 'post',
    timeout: 35_000,
    headers: {
      repeatSubmit: false,
    },
  });
