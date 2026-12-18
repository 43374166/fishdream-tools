// worker.ts —— 独立 Web Worker：逐片读取文件并计算分片 MD5，产出一片立即回传一片
//
// 三条硬约束（改之前务必确认）：
//   1. **必须自包含**：不 import 主线程模块，否则 axios 之类会被卷进 worker。
//   2. **顶层不能有 await**：vite.config.ts 用 worker.format='iife'，顶层 await 会构建失败。
//   3. **不能出现 import/export 之外的 ESM 语法**：worker 脚本经 spawnWorker.ts 的
//      importScripts 代理加载（因为静态资源在 CDN 上是跨域的，见该文件顶部注释）。
//      本文件在打包后是一个自包含 IIFE —— 这是它能被 importScripts 加载的前提。
//
// 同时导出 run()，供主线程兜底路径复用同一份切片逻辑（避免两套实现跑偏）。
import SparkMD5 from 'spark-md5';
import type { ChunkData, WorkerMessage } from './types';

const createChunk = async (
  file: File,
  index: number,
  chunkSize: number
): Promise<ChunkData> => {
  return new Promise((resolve, reject) => {
    const start = index * chunkSize;
    const end = Math.min(start + chunkSize, file.size);
    const spark = new SparkMD5.ArrayBuffer();
    const fileReader = new FileReader();

    fileReader.onload = (e) => {
      try {
        if (!(e.target?.result instanceof ArrayBuffer)) {
          throw new Error('Invalid chunk data');
        }
        spark.append(e.target.result);
        resolve({
          start,
          end,
          hash: spark.end(),
          index,
          blob: new Blob([e.target.result], { type: file.type }),
        });
      } catch (err) {
        reject(err);
      }
    };

    fileReader.onerror = () => reject(new Error('File read failed'));
    fileReader.readAsArrayBuffer(file.slice(start, end));
  });
};

/** 回传一条消息（worker 与主线程兜底共用：兜底路径传入自己的 post 函数） */
type Post = (data: ChunkData | { done: true } | { error: string }) => void;

/**
 * 切片主逻辑：按 [startIndex, endIndex) 逐片读取、算哈希、立刻回传。
 * 抽成函数是为了让 spawnWorker.ts 的主线程兜底能跑**完全相同**的逻辑。
 */
export async function run(
  data: WorkerMessage,
  post: Post = postMessage as Post
): Promise<void> {
  const { file, chunkSize, startIndex, endIndex } = data;
  try {
    for (let i = startIndex; i < endIndex; i++) {
      post(await createChunk(file, i, chunkSize));
    }
    post({ done: true });
  } catch (err) {
    post({ error: err instanceof Error ? err.message : String(err) });
  }
}

// 只有在真正的 worker 作用域里才挂载消息监听（主线程 import 本模块时不能覆盖 window.onmessage）
if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && !self.document) {
  self.onmessage = (e: MessageEvent<WorkerMessage>) => {
    void run(e.data);
  };
}
