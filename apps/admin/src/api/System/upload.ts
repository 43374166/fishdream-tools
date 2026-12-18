import { request } from "@/utils/request";
import type { AxiosProgressEvent } from "axios";

export interface UploadChunkConfig {
  signal?: AbortSignal;
  onUploadProgress?: (progressEvent: AxiosProgressEvent) => void;
}

/** 上传单个分片（服务端校验分片 MD5） */
export const uploadChunk = (formData: FormData, config: UploadChunkConfig = {}) => {
  return request<{ index: number; size: number }>({
    url: '/file/upload-chunk',
    method: 'POST',
    data: formData,
    ...config,
    headers: {
      repeatSubmit: false,
    },
  });
};

/** 查询指定文件已上传的分片索引（断点续传） */
export const getUploadedChunks = (params: { fileKey: string }) => {
  return request<{ uploaded: number[] }>({
    url: '/file/uploaded-chunks',
    method: 'GET',
    params,
  });
};

/** 清理服务端临时分片 */
export const deleteTempChunks = (params: { fileKey: string }) => {
  return request<boolean>({
    url: '/file/chunks',
    method: 'DELETE',
    params,
  });
};

/** 合并分片（校验总大小与全文 MD5，写入文件库） */
export const mergeFileChunks = (data: {
  fileKey: string;
  fileHash: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
}) => {
  return request<Api.System.FileInfo>({
    url: '/file/merge',
    method: 'POST',
    data,
  });
};

/** 秒传检测：根据文件 MD5 判断是否已存在 */
export const checkFileExists = (data: { fileHash: string }) => {
  return request<{ exists: boolean; file: Api.System.FileInfo | null }>({
    url: '/file/check',
    method: 'POST',
    data,
  });
};

/** 文件列表：分页 + 文件名模糊搜索 + 类型过滤（image/video/audio/file/all）；deleted=1 查询回收站 */
export const getFileList = (params: {
  pageNum: number;
  pageSize: number;
  keyword?: string;
  type?: string;
  deleted?: number | string;
}) => {
  return request<{ rows: Api.System.FileInfo[]; total: number }>({
    url: '/file/list',
    method: 'GET',
    params,
  });
};

/** 软删除：将文件移入回收站 */
export const deleteFile = (id: number | string) => {
  return request<boolean>({
    url: `/file/delete/${id}`,
    method: 'DELETE',
  });
};

/** 从回收站恢复文件 */
export const restoreFile = (id: number | string) => {
  return request<boolean>({
    url: `/file/restore/${id}`,
    method: 'POST',
  });
};

/** 永久删除：删除本地 / OBS 对象并删除数据库记录 */
export const deleteFilePermanent = (id: number | string) => {
  return request<boolean>({
    url: `/file/delete-permanent/${id}`,
    method: 'DELETE',
  });
};
