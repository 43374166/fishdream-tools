import { request } from '@/utils/request';

export const extractPPTSource = (data: Api.PPT.ExtractRequest) =>
  request<Api.PPT.ExtractResponse>({
    url: '/ppt/extract',
    method: 'post',
    data,
    timeout: 2 * 60 * 1000,
    headers: {
      repeatSubmit: false,
    },
  });

export const generatePPT = (data: Api.PPT.GenerateRequest) =>
  request<Api.PPT.GenerateResponse>({
    url: '/ppt/generate',
    method: 'post',
    data,
    timeout: 5 * 60 * 1000,
    headers: {
      repeatSubmit: false,
    },
  });
