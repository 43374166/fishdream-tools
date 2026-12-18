import { request } from '@/utils/request';

export const generateWechatArticle = (
  data: Api.WechatArticle.GenerateRequest
) =>
  request<Api.WechatArticle.GenerateResponse>({
    url: '/api/ai/generate',
    method: 'post',
    data,
    timeout: 5 * 60 * 1000,
    headers: {
      repeatSubmit: false,
    },
  });

export const fetchWechatAssets = () =>
  request<Api.WechatArticle.AssetListResponse>({
    url: '/api/assets',
    method: 'get',
  });

export const uploadWechatAsset = (file: File) => {
  const data = new FormData();
  data.append('file', file, file.name);
  return request<Api.WechatArticle.AssetItem>({
    url: '/api/assets/upload',
    method: 'post',
    data,
    timeout: 2 * 60 * 1000,
    headers: {
      repeatSubmit: false,
    },
  });
};

export const sanitizeWechatHtml = (
  data: Api.WechatArticle.SanitizeHTMLRequest
) =>
  request<Api.WechatArticle.SanitizeHTMLResponse>({
    url: '/api/html/sanitize',
    method: 'post',
    data,
    timeout: 30 * 1000,
    headers: {
      repeatSubmit: false,
    },
  });

export const fetchWechatDrafts = () =>
  request<Api.WechatArticle.DraftListResponse>({
    url: '/api/drafts',
    method: 'get',
  });

export const fetchWechatDraft = (draftId: string) =>
  request<Api.WechatArticle.DraftDetail>({
    url: `/api/drafts/${encodeURIComponent(draftId)}`,
    method: 'get',
  });

export const createWechatDraft = (
  data: Api.WechatArticle.DraftPayload
) =>
  request<Api.WechatArticle.DraftDetail>({
    url: '/api/drafts',
    method: 'post',
    data,
    headers: {
      repeatSubmit: false,
    },
  });

export const updateWechatDraft = (
  draftId: string,
  data: Api.WechatArticle.DraftPayload
) =>
  request<Api.WechatArticle.DraftDetail>({
    url: `/api/drafts/${encodeURIComponent(draftId)}`,
    method: 'put',
    data,
    headers: {
      repeatSubmit: false,
    },
  });

export const deleteWechatDraft = (draftId: string) =>
  request<null>({
    url: `/api/drafts/${encodeURIComponent(draftId)}`,
    method: 'delete',
    headers: {
      repeatSubmit: false,
    },
  });

export const fetchWechatGenerations = () =>
  request<Api.WechatArticle.GenerationListResponse>({
    url: '/api/generations',
    method: 'get',
  });

export const fetchWechatGeneration = (generationId: string) =>
  request<Api.WechatArticle.GenerationDetail>({
    url: `/api/generations/${encodeURIComponent(generationId)}`,
    method: 'get',
  });

export const deleteWechatGeneration = (generationId: string) =>
  request<null>({
    url: `/api/generations/${encodeURIComponent(generationId)}`,
    method: 'delete',
    headers: {
      repeatSubmit: false,
    },
  });
