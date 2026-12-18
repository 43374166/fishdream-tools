import { useCallback, useState } from 'react';
import { UploadEngine } from '@/utils/Upload/upload';
import { UPLOAD_WORKER_URL } from '@/utils/Upload/spawnWorker';
import type { UploadTask } from '@/utils/Upload/types';

export function useFileUpload() {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<UploadTask['status']>('waiting');

  const upload = useCallback((file: File) => {
    setProgress(0);
    setStatus('waiting');
    return new Promise<Api.System.FileInfo>((resolve, reject) => {
      let taskId = '';
      let settled = false;
      const engine = new UploadEngine({
        concurrency: 3,
        workerUrl: UPLOAD_WORKER_URL,
        onUpdate: (task) => {
          setProgress(task.progress);
          setStatus(task.status);
          if ((task.status === 'success' || task.status === 'instant') && task.result) {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeout);
            resolve(task.result);
          } else if (task.status === 'error') {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeout);
            reject(new Error(task.error || '文件上传失败'));
          }
        },
      });
      const [task] = engine.addFiles([file]);
      taskId = task.id;
      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        engine.remove(taskId);
        reject(new Error('文件切片超时，请刷新页面后重试'));
      }, 60_000);
      engine.start(taskId).catch((error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        reject(error);
      });
    });
  }, []);

  return { upload, progress, status };
}

