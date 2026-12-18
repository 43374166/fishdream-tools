// types.ts
export interface ChunkData {
  start: number;
  end: number;
  hash: string;
  index: number;
  blob: Blob;
}

export interface WorkerMessage {
  file: File;
  chunkSize: number;
  startIndex: number;
  endIndex: number;
}

export type ChunkStatus =
  | 'pending' // 待处理（切片中/待上传）
  | 'uploading' // 上传中
  | 'done' // 上传完成
  | 'skipped' // 服务端已存在（断点续传）
  | 'error'; // 上传失败

export type UploadStatus =
  | 'waiting' // 待开始
  | 'hashing' // 切片 + 计算哈希中
  | 'uploading' // 分片上传中
  | 'merging' // 服务端合并中
  | 'paused' // 已暂停
  | 'success' // 上传成功
  | 'instant' // 秒传命中
  | 'error'; // 失败

export interface UploadTask {
  id: string;
  file: File;
  fileKey: string; // 确定性 key：name-size-lastModified 的 md5
  fileHash?: string; // 全文 md5（全部分片哈希完成后得到）
  totalChunks: number;
  chunks: ChunkData[];
  uploaded: Set<number>; // 已上传（含服务端已有）分片索引
  chunkProgress: Record<number, number>; // 分片内进度 0-100
  chunkStatus: Record<number, ChunkStatus>;
  status: UploadStatus;
  progress: number; // 总体进度 0-100
  error?: string;
  result?: Api.System.FileInfo; // 秒传/合并后的文件信息
  controllers: AbortController[];
}
