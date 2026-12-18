import { request } from '@/utils/request';
import { getServiceBaseURL } from '@/utils/service';
import type {
  AssetUploadResult,
  GenerateInput,
  GenerateResult,
  ProjectDetail,
  ProjectDoc,
  ProjectListResult,
  ShareAccess,
  ShareResult,
} from './types';

const longTimeout = 6 * 60 * 1000;

export const generatePhotoPlanApi = (data: GenerateInput) =>
  request<GenerateResult>({
    url: '/api/plan/generate',
    method: 'post',
    data,
    timeout: longTimeout,
    headers: { repeatSubmit: false },
  });

export const listPhotoPlansApi = () =>
  request<ProjectListResult>({
    url: '/api/plan/projects',
    method: 'get',
  });

export const getPhotoPlanApi = (id: string) =>
  request<ProjectDetail>({
    url: `/api/plan/projects/${encodeURIComponent(id)}`,
    method: 'get',
  });

export const createPhotoPlanApi = (project: ProjectDoc) =>
  request<ProjectDetail>({
    url: '/api/plan/projects',
    method: 'post',
    data: { project },
    headers: { repeatSubmit: false },
  });

export const updatePhotoPlanApi = (
  id: string,
  project: ProjectDoc,
  baseRevision: number
) =>
  request<ProjectDetail>({
    url: `/api/plan/projects/${encodeURIComponent(id)}`,
    method: 'put',
    data: { project, baseRevision },
    headers: { repeatSubmit: false },
  });

export const deletePhotoPlanApi = (id: string) =>
  request<null>({
    url: `/api/plan/projects/${encodeURIComponent(id)}`,
    method: 'delete',
    headers: { repeatSubmit: false },
  });

export const sharePhotoPlanApi = (
  id: string,
  expiresInSeconds: number,
  allowReadOriginal: boolean
) =>
  request<ShareResult>({
    url: `/api/plan/${encodeURIComponent(id)}/share`,
    method: 'post',
    data: { expiresInSeconds, allowReadOriginal },
    headers: { repeatSubmit: false },
  });

export const uploadPhotoPlanAssetApi = (
  id: string,
  file: File,
  thumb: File
) => {
  const form = new FormData();
  form.append('file', file, file.name);
  form.append('thumb', thumb, thumb.name);
  return request<AssetUploadResult>({
    url: `/api/plan/projects/${encodeURIComponent(id)}/assets`,
    method: 'post',
    data: form,
    timeout: 2 * 60 * 1000,
    headers: { repeatSubmit: false },
  });
};

export const deletePhotoPlanAssetApi = (id: string, assetId: string) =>
  request<AssetUploadResult>({
    url: `/api/plan/projects/${encodeURIComponent(id)}/assets/${encodeURIComponent(assetId)}`,
    method: 'delete',
    headers: { repeatSubmit: false },
  });

function publicBaseURL(): string {
  const isProxy =
    Boolean(import.meta.env.DEV) && import.meta.env.VITE_HTTP_PROXY === 'Y';
  return getServiceBaseURL(import.meta.env as any, isProxy).baseURL;
}

export interface PublicShareEnvelope<T> {
  httpStatus: number;
  code: number;
  msg: string;
  data: T | null;
}

async function publicShareFetch<T>(
  path: string,
  init?: RequestInit
): Promise<PublicShareEnvelope<T>> {
  const response = await fetch(`${publicBaseURL()}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers || {}),
    },
  });
  let payload: any = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  return {
    httpStatus: response.status,
    code: Number(payload?.code ?? response.status),
    msg: String(payload?.msg || (response.ok ? '请求成功' : '请求失败')),
    data: (payload?.data ?? null) as T | null,
  };
}

export const getSharedPhotoPlan = (token: string) =>
  publicShareFetch<ShareAccess>(`/api/share/${encodeURIComponent(token)}`);

export const saveSharedPhotoPlan = (
  token: string,
  payload: {
    project: ProjectDoc;
    baseRevision: number;
    baseProject: ProjectDoc;
    strategy: 'reject' | 'merge' | 'overwrite';
    nickname: string;
  }
) =>
  publicShareFetch<ShareAccess>(
    `/api/share/${encodeURIComponent(token)}/plan`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );

export function apiErrorText(error: unknown, fallback: string): string {
  if (!error) return fallback;
  const value = error as {
    message?: string;
    response?: { data?: { msg?: string; message?: string } };
  };
  return (
    value.response?.data?.msg ||
    value.response?.data?.message ||
    value.message ||
    fallback
  );
}
