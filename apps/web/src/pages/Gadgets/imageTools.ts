export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export interface CanvasCompressionResult {
  blob: Blob;
  width: number;
  height: number;
  mime: string;
  quality: number;
  bytes: number;
  compressed: boolean;
}

export interface CompressedImageResult extends CanvasCompressionResult {
  dataUrl: string;
}

interface CompressionOptions {
  mime?: 'image/png' | 'image/jpeg' | 'image/webp';
  maxBytes?: number;
  minSide?: number;
}

interface FileCompressionOptions extends CompressionOptions {
  maxDimension: number;
  backgroundFill?: string;
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('图片加载失败'));
    image.src = src;
  });
}

export async function loadImageFile(file: File) {
  const url = URL.createObjectURL(file);
  try {
    return await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number
) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('图片编码失败'));
      },
      mime,
      quality
    );
  });
}

export async function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(blob);
  });
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 600);
}

export async function compressCanvas(
  source: HTMLCanvasElement,
  options: CompressionOptions = {}
): Promise<CanvasCompressionResult> {
  const requestedMime = options.mime ?? 'image/png';
  const maxBytes = options.maxBytes ?? MAX_IMAGE_BYTES;
  const minSide = options.minSide ?? 160;
  const sourceWidth = source.width;
  const sourceHeight = source.height;
  const qualitySteps = [0.92, 0.84, 0.76, 0.68, 0.6];
  let scale = 1;

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const target =
      width === sourceWidth && height === sourceHeight
        ? source
        : resizeCanvas(source, width, height);

    if (requestedMime === 'image/png') {
      const blob = await canvasToBlob(target, 'image/png');
      if (blob.size <= maxBytes) {
        return {
          blob,
          width,
          height,
          mime: blob.type || 'image/png',
          quality: 1,
          bytes: blob.size,
          compressed: width !== sourceWidth || height !== sourceHeight,
        };
      }
    } else {
      for (const quality of qualitySteps) {
        const blob = await canvasToBlob(target, requestedMime, quality);
        if (blob.size <= maxBytes) {
          return {
            blob,
            width,
            height,
            mime: blob.type || requestedMime,
            quality,
            bytes: blob.size,
            compressed: width !== sourceWidth || height !== sourceHeight,
          };
        }
      }
    }

    if (Math.max(width, height) <= minSide) break;
    scale *= 0.84;
  }

  throw new Error('图片无法压缩到 2MB 以内，请更换背景图或降低导出尺寸');
}

export async function compressImageFile(
  file: File,
  options: FileCompressionOptions
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择图片文件');
  }
  if (file.size > 30 * 1024 * 1024) {
    throw new Error('图片不能超过 30MB');
  }
  const image = await loadImageFile(file);
  const scale = Math.min(
    1,
    options.maxDimension / Math.max(image.naturalWidth, image.naturalHeight, 1)
  );
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('当前浏览器无法处理图片');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  if (options.backgroundFill) {
    context.fillStyle = options.backgroundFill;
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(image, 0, 0, width, height);
  const result = await compressCanvas(canvas, options);
  return {
    ...result,
    dataUrl: await blobToDataUrl(result.blob),
  };
}

function resizeCanvas(
  source: HTMLCanvasElement,
  width: number,
  height: number
) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('当前浏览器无法创建图片画布');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, 0, 0, width, height);
  return canvas;
}
