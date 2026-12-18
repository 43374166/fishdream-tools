import { removeBackground } from '@imgly/background-removal';
import type {
  CutoutDevice,
  CutoutWorkerRequest,
  CutoutWorkerResponse,
} from './workerProtocol';

const workerScope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<CutoutWorkerRequest>) => void) | null;
  postMessage: (message: CutoutWorkerResponse, transfer?: Transferable[]) => void;
};

workerScope.onmessage = async (event) => {
  if (event.data?.type !== 'cutout') return;
  const { jobId, buffer, mimeType, publicPath } = event.data;

  let activeDevice: CutoutDevice = (await supportsWebGpu()) ? 'gpu' : 'cpu';
  let highestPercent = 0;
  const sendProgress = (percent: number, label: string) => {
    highestPercent = Math.max(highestPercent, Math.min(100, percent));
    workerScope.postMessage({
      type: 'progress',
      jobId,
      percent: highestPercent,
      label,
      device: activeDevice,
    });
  };

  try {
    const source = new Blob([buffer], {
      type: mimeType || 'image/jpeg',
    });
    const runCutout = (device: CutoutDevice) =>
      removeBackground(source, {
        model: 'isnet_fp16',
        output: { format: 'image/png' },
        device,
        rescale: true,
        proxyToWorker: false,
        ...(publicPath ? { publicPath } : {}),
        progress: (key: string, current: number, total: number) => {
          const safeTotal = Math.max(1, total || 1);
          const ratio = Math.min(1, Math.max(0, current / safeTotal));

          if (key.startsWith('fetch:')) {
            if (key.includes('/models/')) {
              sendProgress(
                Math.round(ratio * 25),
                activeDevice === 'gpu'
                  ? '正在下载本地抠图模型（WebGPU 加速，仅首次需要）…'
                  : '正在下载本地抠图模型（CPU 回退，仅首次需要）…'
              );
            } else {
              sendProgress(
                25 + Math.round(ratio * 12),
                activeDevice === 'gpu'
                  ? '正在加载 WebGPU 推理组件…'
                  : 'WebGPU 不可用，正在加载 CPU 推理组件…'
              );
            }
            return;
          }

          if (key === 'compute:decode') {
            sendProgress(40, '正在读取照片像素…');
          } else if (key === 'compute:inference') {
            sendProgress(
              46,
              activeDevice === 'gpu'
                ? 'WebGPU 正在识别人物轮廓…'
                : 'CPU 正在识别人物轮廓…'
            );
          } else if (key === 'compute:mask') {
            sendProgress(86, '正在生成透明人物图层…');
          } else if (key === 'compute:encode' && current >= 4) {
            sendProgress(100, '透明人物图层已生成');
          } else if (key === 'compute:encode') {
            sendProgress(92, '正在编码透明 PNG…');
          }
        },
      });

    let resultBlob: Blob;
    try {
      resultBlob = await runCutout(activeDevice);
    } catch (error) {
      if (activeDevice !== 'gpu') throw error;
      activeDevice = 'cpu';
      highestPercent = Math.min(highestPercent, 38);
      sendProgress(38, 'WebGPU 推理异常，已自动切换 CPU 重试…');
      resultBlob = await runCutout('cpu');
    }

    const resultBuffer = await resultBlob.arrayBuffer();
    workerScope.postMessage(
      {
        type: 'done',
        jobId,
        buffer: resultBuffer,
        device: activeDevice,
      },
      [resultBuffer]
    );
  } catch (error) {
    workerScope.postMessage({
      type: 'error',
      jobId,
      message: friendlyCutoutError(error),
    });
  }
};

async function supportsWebGpu() {
  const nav = (
    globalThis as {
      navigator?: {
        gpu?: {
          requestAdapter?: () => Promise<unknown | null>;
        };
      };
    }
  ).navigator;
  if (!nav?.gpu?.requestAdapter) return false;
  try {
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

function friendlyCutoutError(error: unknown) {
  const message =
    error instanceof Error ? String(error.message || '') : String(error || '');
  const lower = message.toLowerCase();
  if (
    lower.includes('fetch') ||
    lower.includes('network') ||
    lower.includes('failed to load') ||
    lower.includes('resource') ||
    lower.includes('cors')
  ) {
    return '抠图模型加载失败，请检查网络连接后重试；如已配置自建模型路径，请确认资源地址可访问。';
  }
  if (
    lower.includes('memory') ||
    lower.includes('allocation') ||
    lower.includes('out of bounds')
  ) {
    return '图片过大导致浏览器内存不足，请缩小图片尺寸后重试。';
  }
  if (lower.includes('canvas') || lower.includes('offscreen')) {
    return '当前浏览器不支持本地抠图所需的图像能力，请更换新版 Chrome、Edge 或 Safari 后重试。';
  }
  return message
    ? `本地抠图失败：${message}`
    : '本地抠图失败，请重试或选择“跳过抠图仅裁切”。';
}
