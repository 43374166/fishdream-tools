import { request } from '@/utils/request';
import { getServiceBaseURL } from '@/utils/service';
import type {
  GenerateInput,
  GenerateResult,
  ProjectDetail,
  ProjectDoc,
  ProjectListResult,
  ShareAccess,
  ShareResult,
} from './types';

export const generateVideoPlanApi = (data: GenerateInput) =>
  request<GenerateResult>({ url: '/api/video-plan/generate', method: 'post', data, timeout: 6 * 60 * 1000, headers: { repeatSubmit: false } });
export const listVideoPlansApi = () => request<ProjectListResult>({ url: '/api/video-plan/projects', method: 'get' });
export const getVideoPlanApi = (id: string) => request<ProjectDetail>({ url: `/api/video-plan/projects/${encodeURIComponent(id)}`, method: 'get' });
export const createVideoPlanApi = (project: ProjectDoc) =>
  request<ProjectDetail>({ url: '/api/video-plan/projects', method: 'post', data: { project }, headers: { repeatSubmit: false } });
export const updateVideoPlanApi = (id: string, project: ProjectDoc, baseRevision: number) =>
  request<ProjectDetail>({ url: `/api/video-plan/projects/${encodeURIComponent(id)}`, method: 'put', data: { project, baseRevision }, headers: { repeatSubmit: false } });
export const deleteVideoPlanApi = (id: string) =>
  request<null>({ url: `/api/video-plan/projects/${encodeURIComponent(id)}`, method: 'delete', headers: { repeatSubmit: false } });
export const shareVideoPlanApi = (id: string, expiresInSeconds: number, allowReadOriginal: boolean) =>
  request<ShareResult>({ url: `/api/video-plan/${encodeURIComponent(id)}/share`, method: 'post', data: { expiresInSeconds, allowReadOriginal }, headers: { repeatSubmit: false } });

function publicBaseURL(): string {
  const isProxy = Boolean(import.meta.env.DEV) && import.meta.env.VITE_HTTP_PROXY === 'Y';
  return getServiceBaseURL(import.meta.env as any, isProxy).baseURL;
}

export interface VideoShareEnvelope<T> {
  httpStatus: number;
  code: number;
  msg: string;
  data: T | null;
}

async function publicFetch<T>(path: string, init?: RequestInit): Promise<VideoShareEnvelope<T>> {
  const response = await fetch(`${publicBaseURL()}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...(init?.headers || {}) },
  });
  let payload: any = null;
  try { payload = await response.json(); } catch { payload = null; }
  return { httpStatus: response.status, code: Number(payload?.code ?? response.status), msg: String(payload?.msg || '请求失败'), data: (payload?.data ?? null) as T | null };
}

export const getSharedVideoPlan = (token: string) => publicFetch<ShareAccess>(`/api/video-share/${encodeURIComponent(token)}`);
export const saveSharedVideoPlan = (
  token: string,
  payload: { project: ProjectDoc; baseRevision: number; baseProject: ProjectDoc; strategy: 'reject' | 'merge' | 'overwrite'; nickname: string }
) => publicFetch<ShareAccess>(`/api/video-share/${encodeURIComponent(token)}/plan`, { method: 'PUT', body: JSON.stringify(payload) });

export function videoApiError(error: unknown, fallback: string): string {
  if (!error) return fallback;
  const value = error as { message?: string; response?: { data?: { msg?: string } } };
  return value.response?.data?.msg || value.message || fallback;
}
