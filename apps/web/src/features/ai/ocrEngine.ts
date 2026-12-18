export interface OCRFileResult {
  fileName: string;
  text: string;
  pages: number;
}

export interface OCRRunResult {
  text: string;
  files: OCRFileResult[];
}

type ProgressHandler = (progress: number, message: string) => void;

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'bmp']);
const OCR_CACHE_PREFIX = 'fishdream:ocr:v1:';
const OCR_CACHE_VERSION = 1;

interface OCRCachePayload {
  version: number;
  result: OCRRunResult;
}

function extensionOf(name: string) {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export function ocrCacheKey(fileHash: string) {
  return `file:${fileHash.trim().toLowerCase()}`;
}

export async function recognizeFiles(
  files: File[],
  onProgress?: ProgressHandler,
  cacheKey?: string
): Promise<OCRRunResult> {
  if (!files.length) {
    throw new Error('请先选择图片或扫描 PDF');
  }
  const normalizedCacheKey = files.length === 1 ? cacheKey?.trim() : '';
  if (normalizedCacheKey) {
    const cached = readOCRCache(normalizedCacheKey);
    if (cached) {
      onProgress?.(100, '已复用历史 OCR 结果');
      return cached;
    }
  }

  const { createWorker } = await import('tesseract.js');
  let activeFile = files[0]?.name ?? '';
  const worker = await createWorker('chi_sim+eng', 1, {
    logger: (message) => {
      const value = Number(message.progress ?? 0);
      onProgress?.(
        Math.max(0, Math.min(100, Math.round(value * 100))),
        `${activeFile} · ${message.status || '识别中'}`
      );
    },
  });

  const results: OCRFileResult[] = [];
  try {
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      activeFile = file.name;
      const ext = extensionOf(file.name);
      if (ext === 'pdf') {
        const result = await recognizePDF(file, worker, (progress, message) => {
          const overall = ((index + progress / 100) / files.length) * 100;
          onProgress?.(Math.round(overall), message);
        });
        results.push(result);
      } else if (IMAGE_EXTENSIONS.has(ext) || file.type.startsWith('image/')) {
        onProgress?.(
          Math.round((index / files.length) * 100),
          `${file.name} · 正在识别`
        );
        const result = await worker.recognize(file);
        results.push({
          fileName: file.name,
          text: result.data.text.trim(),
          pages: 1,
        });
      } else {
        throw new Error(`${file.name} 不是支持的图片或 PDF`);
      }
    }
  } finally {
    await worker.terminate();
  }

  const result: OCRRunResult = {
    files: results,
    text: results
      .map((result) => `## ${result.fileName}\n\n${result.text}`)
      .join('\n\n'),
  };
  if (normalizedCacheKey) {
    writeOCRCache(normalizedCacheKey, result);
  }
  return result;
}

function readOCRCache(cacheKey: string): OCRRunResult | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(`${OCR_CACHE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OCRCachePayload>;
    if (parsed.version !== OCR_CACHE_VERSION || !isOCRRunResult(parsed.result)) {
      return null;
    }
    return parsed.result;
  } catch {
    return null;
  }
}

function writeOCRCache(cacheKey: string, result: OCRRunResult) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const payload: OCRCachePayload = {
      version: OCR_CACHE_VERSION,
      result,
    };
    window.localStorage.setItem(
      `${OCR_CACHE_PREFIX}${cacheKey}`,
      JSON.stringify(payload)
    );
  } catch {
    // 浏览器缓存空间不足或被禁用时不影响本次 OCR 结果。
  }
}

function isOCRRunResult(value: unknown): value is OCRRunResult {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<OCRRunResult>;
  if (typeof candidate.text !== 'string' || !Array.isArray(candidate.files)) {
    return false;
  }
  return candidate.files.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const file = item as Partial<OCRFileResult>;
    return (
      typeof file.fileName === 'string' &&
      typeof file.text === 'string' &&
      typeof file.pages === 'number'
    );
  });
}

async function recognizePDF(
  file: File,
  worker: Awaited<ReturnType<typeof import('tesseract.js').createWorker>>,
  onProgress?: ProgressHandler
) {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const pdfDocument = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pageTexts: string[] = [];

  for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
    const page = await pdfDocument.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('当前浏览器无法创建 PDF 渲染画布');
    }
    await page.render({ canvasContext: context, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL('image/png');
    const result = await worker.recognize(dataUrl);
    pageTexts.push(`### 第 ${pageNumber} 页\n\n${result.data.text.trim()}`);
    onProgress?.(
      Math.round((pageNumber / pdfDocument.numPages) * 100),
      `${file.name} · 第 ${pageNumber}/${pdfDocument.numPages} 页`
    );
  }

  return {
    fileName: file.name,
    text: pageTexts.join('\n\n'),
    pages: pdfDocument.numPages,
  };
}
