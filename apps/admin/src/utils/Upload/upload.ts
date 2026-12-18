// upload.ts —— 大文件上传引擎
// 特性：边切片边上传（worker 产出一片立即入上传池）、断点续传（确定性 fileKey）、
//       秒传检测（全文 md5 完成后）、分片自动重试、暂停/恢复、字节级进度统计
import SparkMD5 from 'spark-md5';
import {
  uploadChunk,
  getUploadedChunks,
  mergeFileChunks,
  checkFileExists,
  deleteTempChunks,
} from '@/api/System/upload';
import type { ChunkData, UploadTask } from './types';
import { spawnUploadWorker, type WorkerHandle } from './spawnWorker';

const DEFAULT_CHUNK_SIZE = 5 * 1024 * 1024; // 5MB

export interface UploadEngineOptions {
  concurrency?: number; // 并发上传分片数
  chunkSize?: number; // 分片大小
  retries?: number; // 分片自动重试次数
  onUpdate?: (task: UploadTask) => void; // 任务状态变更回调（传快照）
  /**
   * 切片 worker 脚本地址，由调用方写成 `new URL('./worker.ts', import.meta.url)`
   * 交给 Vite 静态分析（构建后被替换成 CDN 绝对地址）。
   *
   * ⚠️ 必须经由 spawnUploadWorker 创建，**不要**直接 `new Worker(该地址)`：
   *    静态资源在 CDN 上是跨域的，而 Worker 构造器要求同源，会抛 SecurityError。
   *    详见 spawnWorker.ts 顶部注释。
   */
  workerUrl?: string | URL;
}

// 轻量异步队列：worker 产出分片 -> 上传池消费
class AsyncQueue<T> {
  private items: T[] = [];
  private waiters: Array<(item: T | null) => void> = [];
  private closed = false;

  push(item: T) {
    const waiter = this.waiters.shift();
    if (waiter) waiter(item);
    else this.items.push(item);
  }

  close() {
    this.closed = true;
    this.waiters.forEach((w) => w(null));
    this.waiters = [];
  }

  async pop(): Promise<T | null> {
    if (this.items.length > 0) return this.items.shift()!;
    if (this.closed) return null;
    return new Promise((resolve) => this.waiters.push(resolve));
  }
}

// 引擎内部状态（不进任务快照）
interface TaskRuntime {
  spark: SparkMD5; // 默认实现，append 接受分片 hash 字符串
  nextHashIndex: number; // 已按序进入全文 md5 的分片数
  hashBuffer: Map<number, string>; // 乱序到达的分片 hash 暂存
  slicingDone: boolean;
  hashResolved: boolean;
  instantChecked: boolean; // 秒传检测已出结果（false 时不触发合并）
  mergeStarted: boolean;
  queue: AsyncQueue<ChunkData> | null;
  poolRunning: boolean;
  activeLoops: number;
}

// 状态判断辅助：参数传递会破坏 TS 对 task.status 属性的过度窄化
const hasStatus = (task: UploadTask, ...statuses: UploadTask['status'][]) =>
  statuses.includes(task.status);

let taskSeq = 0;

export class UploadEngine {
  private tasks = new Map<string, UploadTask>();
  private runtimes = new Map<string, TaskRuntime>();
  private lastUpdateAt = new Map<string, number>();

  private concurrency: number;
  private chunkSize: number;
  private retries: number;
  private onUpdate?: (task: UploadTask) => void;
  private workerUrl?: string | URL;

  constructor(options: UploadEngineOptions = {}) {
    this.concurrency = options.concurrency ?? 3;
    this.chunkSize = options.chunkSize ?? DEFAULT_CHUNK_SIZE;
    this.retries = options.retries ?? 3;
    this.onUpdate = options.onUpdate;
    this.workerUrl = options.workerUrl;
  }

  getTasks(): UploadTask[] {
    return Array.from(this.tasks.values()).map((t) => this.snapshot(t));
  }

  // 确定性 fileKey：同名同大小同修改时间 => 同 key，刷新页面后仍可断点续传
  private computeFileKey(file: File): string {
    return SparkMD5.hash(`${file.name}-${file.size}-${file.lastModified}`);
  }

  addFiles(files: File[]): UploadTask[] {
    return files.map((file) => {
      const totalChunks = Math.max(1, Math.ceil(file.size / this.chunkSize));
      const task: UploadTask = {
        id: `task-${Date.now()}-${taskSeq++}`,
        file,
        fileKey: this.computeFileKey(file),
        totalChunks,
        chunks: new Array(totalChunks),
        uploaded: new Set(),
        chunkProgress: {},
        chunkStatus: {},
        status: 'waiting',
        progress: 0,
        controllers: [],
      };
      this.tasks.set(task.id, task);
      return this.snapshot(task);
    });
  }

  remove(taskId: string) {
    const task = this.tasks.get(taskId);
    if (task) this.abortTask(task);
    this.tasks.delete(taskId);
    this.runtimes.delete(taskId);
  }

  pause(taskId: string) {
    const task = this.tasks.get(taskId);
    if (!task) return;
    if (task.status !== 'hashing' && task.status !== 'uploading') return;
    task.status = 'paused';
    this.abortTask(task);
    this.update(task, true);
  }

  private abortTask(task: UploadTask) {
    task.controllers.forEach((c) => c.abort());
    task.controllers = [];
  }

  /** 开始 / 恢复 / 重试上传 */
  async start(taskId: string) {
    const task = this.tasks.get(taskId);
    if (!task) return;
    if (['hashing', 'uploading', 'merging', 'success', 'instant'].includes(task.status)) {
      return;
    }

    task.error = undefined;
    task.result = undefined;
    task.status = 'hashing';
    this.update(task, true);

    // 断点续传：查询服务端已传分片（fileKey 确定性，跨会话有效）
    const uploaded = await this.queryUploaded(task);
    if (hasStatus(task, 'paused', 'error')) {
      return; // 查询期间被暂停/失败
    }
    task.uploaded = new Set(uploaded);
    uploaded.forEach((i) => {
      task.chunkStatus[i] = 'skipped';
    });
    this.update(task, true);

    this.ensureSlicing(task);
    this.ensureUploadPool(task);

    // 恢复场景：哈希已就绪但秒传检测未执行（如哈希完成时处于暂停态）
    const rt = this.getRuntime(task);
    if (rt.hashResolved && !rt.instantChecked && task.fileHash) {
      this.onHashReady(task, task.fileHash);
    }
  }

  private async queryUploaded(task: UploadTask): Promise<number[]> {
    try {
      const { data } = await getUploadedChunks({ fileKey: task.fileKey });
      return data?.uploaded ?? [];
    } catch {
      return [];
    }
  }

  // ---------- 切片与哈希 ----------

  private getRuntime(task: UploadTask): TaskRuntime {
    let rt = this.runtimes.get(task.id);
    if (!rt) {
      rt = {
        spark: new SparkMD5(),
        nextHashIndex: 0,
        hashBuffer: new Map(),
        slicingDone: false,
        hashResolved: false,
        instantChecked: false,
        mergeStarted: false,
        queue: null,
        poolRunning: false,
        activeLoops: 0,
      };
      this.runtimes.set(task.id, rt);
    }
    return rt;
  }

  /** 对缺失分片区间启动 worker（支持暂停后恢复，只切未完成的部分） */
  private ensureSlicing(task: UploadTask) {
    const rt = this.getRuntime(task);
    if (rt.slicingDone) {
      this.maybeResolveHash(task);
      return;
    }

    const total = task.totalChunks;
    const missing: Array<[number, number]> = [];
    let i = 0;
    while (i < total) {
      if (!task.chunks[i]) {
        let j = i;
        while (j < total && !task.chunks[j]) j++;
        missing.push([i, j]);
        i = j;
      } else {
        i++;
      }
    }

    if (missing.length === 0) {
      rt.slicingDone = true;
      rt.queue?.close();
      this.maybeResolveHash(task);
      return;
    }

    const maxWorkers = Math.min(navigator.hardwareConcurrency || 4, 8);
    for (const [start, end] of missing) {
      const count = end - start;
      const workerCount = Math.min(maxWorkers, Math.max(1, Math.ceil(count / 4)));
      const perWorker = Math.ceil(count / workerCount);
      for (let w = 0; w < workerCount; w++) {
        const ws = start + w * perWorker;
        const we = Math.min(ws + perWorker, end);
        this.spawnWorker(task, ws, we);
      }
    }
  }

  private spawnWorker(task: UploadTask, startIndex: number, endIndex: number) {
    const rt = this.getRuntime(task);

    // 静态资源在 CDN（跨域）上，Worker 构造器又强制同源 —— 必须走 Blob 代理，
    // 直接 new Worker(cdn绝对地址) 会抛 SecurityError（大文件上传必现）。
    // 详见 spawnWorker.ts 顶部注释。
    let worker: WorkerHandle;
    try {
      worker = spawnUploadWorker({ url: this.workerUrl ?? '' });
    } catch (err) {
      this.failTask(task, `切片 Worker 不可用: ${this.errMsg(err)}`);
      return;
    }

    worker.postMessage({
      file: task.file,
      chunkSize: this.chunkSize,
      startIndex,
      endIndex,
    });

    worker.onmessage = (e: MessageEvent<ChunkData | { done?: boolean; error?: string }>) => {
      const msg = e.data as ChunkData & { done?: boolean; error?: string };

      if (msg.done) {
        worker.terminate();
        if (this.isSlicingDone(task)) {
          rt.slicingDone = true;
          rt.queue?.close();
        }
        this.maybeResolveHash(task);
        return;
      }

      if (msg.error) {
        worker.terminate();
        this.failTask(task, `切片失败: ${msg.error}`);
        return;
      }

      const chunk = msg as ChunkData;
      task.chunks[chunk.index] = chunk;
      task.chunkStatus[chunk.index] = task.uploaded.has(chunk.index) ? 'skipped' : 'pending';

      // 全文 md5 按序推进（乱序到达先放 buffer）
      if (chunk.index === rt.nextHashIndex) {
        rt.spark.append(chunk.hash);
        rt.nextHashIndex++;
        while (rt.hashBuffer.has(rt.nextHashIndex)) {
          rt.spark.append(rt.hashBuffer.get(rt.nextHashIndex)!);
          rt.hashBuffer.delete(rt.nextHashIndex);
          rt.nextHashIndex++;
        }
      } else {
        rt.hashBuffer.set(chunk.index, chunk.hash);
      }
      this.maybeResolveHash(task);

      // 边切片边上传：分片就绪立即入队
      rt.queue?.push(chunk);
    };

    worker.onerror = (err: unknown) => {
      worker.terminate();
      // 兜底路径启动失败时 err 是 Error，worker 内部异常时是 ErrorEvent
      const detail =
        err instanceof ErrorEvent
          ? err.message || '脚本加载/执行失败'
          : this.errMsg(err);
      this.failTask(task, `切片 Worker 异常: ${detail}`);
    };
  }

  private isSlicingDone(task: UploadTask): boolean {
    return task.chunks.every((c) => !!c);
  }

  private maybeResolveHash(task: UploadTask) {
    const rt = this.getRuntime(task);
    if (rt.hashResolved) return;
    if (!rt.slicingDone || rt.nextHashIndex !== task.totalChunks) return;

    rt.hashResolved = true;
    task.fileHash = rt.spark.end();
    this.onHashReady(task, task.fileHash);
  }

  /** 全文 md5 就绪：秒传检测 -> 不重复则放开合并开关 */
  private async onHashReady(task: UploadTask, fileHash: string) {
    if (hasStatus(task, 'paused', 'error', 'instant')) {
      return;
    }

    try {
      const { data, error } = await checkFileExists({ fileHash });
      if (hasStatus(task, 'paused', 'error')) return;

      if (!error && data?.exists && data.file) {
        // 秒传命中：中断传输、清理服务端临时分片
        this.abortTask(task);
        task.status = 'instant';
        task.result = data.file;
        task.progress = 100;
        task.chunks.forEach((_, i) => {
          task.chunkStatus[i] = 'skipped';
        });
        deleteTempChunks({ fileKey: task.fileKey }).catch(() => {});
        this.update(task, true);
        return;
      }
    } catch {
      // 秒传检测失败不阻断上传
    }

    this.getRuntime(task).instantChecked = true;
    this.maybeMerge(task);
  }

  // ---------- 分片上传 ----------

  private ensureUploadPool(task: UploadTask) {
    const rt = this.getRuntime(task);
    if (!rt.queue) {
      rt.queue = new AsyncQueue<ChunkData>();
    }
    if (rt.poolRunning) return;
    rt.poolRunning = true;

    for (let i = 0; i < this.concurrency; i++) {
      rt.activeLoops++;
      this.uploadLoop(task, rt.queue);
    }
  }

  private async uploadLoop(task: UploadTask, queue: AsyncQueue<ChunkData>) {
    const rt = this.getRuntime(task);
    try {
      while (true) {
        if (hasStatus(task, 'paused', 'error', 'instant')) {
          return;
        }
        const chunk = await queue.pop();
        if (!chunk) return; // 队列关闭且已消费完

        if (hasStatus(task, 'paused', 'error', 'instant')) {
          return;
        }
        if (task.uploaded.has(chunk.index)) continue;

        if (task.status === 'hashing') {
          task.status = 'uploading';
          this.update(task, true);
        }

        await this.uploadChunkWithRetry(task, chunk);
        if (hasStatus(task, 'error')) return; // 重试耗尽，任务失败
      }
    } finally {
      rt.activeLoops--;
      if (rt.activeLoops <= 0) {
        rt.poolRunning = false;
        this.maybeMerge(task);
      }
    }
  }

  private async uploadChunkWithRetry(task: UploadTask, chunk: ChunkData) {
    const formData = new FormData();
    formData.append('chunk', chunk.blob, 'chunk');
    formData.append('fileKey', task.fileKey);
    formData.append('index', String(chunk.index));
    formData.append('hash', chunk.hash);

    task.chunkStatus[chunk.index] = 'uploading';
    task.chunkProgress[chunk.index] = 0;
    this.update(task, true);

    let lastError: unknown = null;
    for (let attempt = 1; attempt <= this.retries; attempt++) {
      if (hasStatus(task, 'paused', 'instant')) return;

      const controller = new AbortController();
      task.controllers.push(controller);
      try {
        const { error } = await uploadChunk(formData, {
          signal: controller.signal,
          onUploadProgress: (e) => {
            if (e.total) {
              task.chunkProgress[chunk.index] = Math.min(
                99,
                Math.round((e.loaded / e.total) * 100)
              );
              this.recalcProgress(task);
              this.update(task);
            }
          },
        });
        if (error) throw error;

        task.uploaded.add(chunk.index);
        task.chunkStatus[chunk.index] = 'done';
        task.chunkProgress[chunk.index] = 100;
        this.recalcProgress(task);
        this.update(task, true);
        this.maybeMerge(task);
        return;
      } catch (err) {
        lastError = err;
        // 用户主动暂停不重试
        if (hasStatus(task, 'paused', 'instant')) return;
        if (attempt < this.retries) {
          await new Promise((r) => setTimeout(r, 300 * attempt));
        }
      } finally {
        task.controllers = task.controllers.filter((c) => c !== controller);
      }
    }

    task.chunkStatus[chunk.index] = 'error';
    this.failTask(task, `分片 ${chunk.index} 上传失败: ${this.errMsg(lastError)}`);
  }

  // ---------- 合并 ----------

  private maybeMerge(task: UploadTask) {
    const rt = this.getRuntime(task);
    if (rt.mergeStarted) return;
    if (task.status !== 'uploading' && task.status !== 'hashing') return;
    if (!task.fileHash || !rt.instantChecked) return; // 秒传检测出结果前不合并

    const allDone = task.chunks.every((c) => !!c && task.uploaded.has(c.index));
    if (!allDone) return;

    rt.mergeStarted = true;
    this.doMerge(task);
  }

  private async doMerge(task: UploadTask) {
    task.status = 'merging';
    this.update(task, true);

    const { data, error } = await mergeFileChunks({
      fileKey: task.fileKey,
      fileHash: task.fileHash!,
      fileName: task.file.name,
      fileSize: task.file.size,
      mimeType: task.file.type || 'application/octet-stream',
    });

    if (hasStatus(task, 'paused')) return; // 合并期间被暂停（不可中断，忽略结果）

    if (error || !data) {
      this.getRuntime(task).mergeStarted = false;
      this.failTask(task, this.errMsg(error));
      return;
    }

    task.status = 'success';
    task.result = data;
    task.progress = 100;
    this.update(task, true);
  }

  // ---------- 工具 ----------

  private failTask(task: UploadTask, message: string) {
    if (hasStatus(task, 'paused')) return;
    this.abortTask(task);
    task.status = 'error';
    task.error = message;
    this.update(task, true);
  }

  private recalcProgress(task: UploadTask) {
    let bytes = 0;
    for (let i = 0; i < task.totalChunks; i++) {
      const chunk = task.chunks[i];
      if (!chunk) continue;
      const status = task.chunkStatus[i];
      const size = chunk.end - chunk.start;
      if (status === 'done' || status === 'skipped') {
        bytes += size;
      } else if (status === 'uploading') {
        bytes += (size * (task.chunkProgress[i] || 0)) / 100;
      }
    }
    task.progress = task.file.size
      ? Math.min(100, Math.round((bytes / task.file.size) * 100))
      : 0;
  }

  private errMsg(err: unknown): string {
    const anyErr = err as { response?: { data?: { msg?: string } }; message?: string };
    return anyErr?.response?.data?.msg || anyErr?.message || '网络错误';
  }

  /** 节流通知（进度类高频更新 100ms 一次，状态切换立即通知） */
  private update(task: UploadTask, force = false) {
    if (!this.tasks.has(task.id)) return; // 任务已删除
    if (!force) {
      const now = Date.now();
      const last = this.lastUpdateAt.get(task.id) || 0;
      if (now - last < 100) return;
      this.lastUpdateAt.set(task.id, now);
    }
    this.onUpdate?.(this.snapshot(task));
  }

  private snapshot(task: UploadTask): UploadTask {
    return {
      ...task,
      chunks: [...task.chunks],
      uploaded: new Set(task.uploaded),
      chunkProgress: { ...task.chunkProgress },
      chunkStatus: { ...task.chunkStatus },
      controllers: [...task.controllers],
    };
  }
}
