import { request } from '@/utils/request';

export const fetchGadgetExportMe = () =>
  request<Api.GadgetExport.MeResponse>({
    url: '/me',
    method: 'get',
  });

export const authorizeGadgetExport = (
  data: Api.GadgetExport.AuthorizeRequest
) =>
  request<Api.GadgetExport.AuthorizeResponse>({
    url: '/export/authorize',
    method: 'post',
    data,
    headers: {
      repeatSubmit: false,
    },
  });

export const confirmGadgetExport = (data: Api.GadgetExport.ConfirmRequest) =>
  request<Api.GadgetExport.ConfirmResponse>({
    url: '/export/confirm',
    method: 'post',
    data,
    headers: {
      repeatSubmit: false,
    },
  });
