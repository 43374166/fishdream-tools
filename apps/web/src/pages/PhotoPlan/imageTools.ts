export interface PreparedReferenceImage {
  file: File;
  thumb: File;
  width: number;
  height: number;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('无法解析这张图片，请转换为 JPG、PNG 或 WebP'));
    };
    image.src = url;
  });
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('图片压缩失败'))),
      'image/jpeg',
      quality
    );
  });
}

async function resizeJpeg(
  image: HTMLImageElement,
  maxEdge: number,
  quality: number
): Promise<{ blob: Blob; width: number; height: number }> {
  const ratio = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * ratio));
  const height = Math.max(1, Math.round(image.naturalHeight * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器无法处理图片');
  ctx.fillStyle = '#0c0d0f';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, width, height);
  return { blob: await canvasToJpeg(canvas, quality), width, height };
}

export async function prepareReferenceImage(
  source: File
): Promise<PreparedReferenceImage> {
  if (!source.type.startsWith('image/')) {
    throw new Error('请选择图片文件');
  }
  if (source.size > 30 * 1024 * 1024) {
    throw new Error('原图不能超过 30MB');
  }
  const image = await loadImage(source);
  const full = await resizeJpeg(image, 1600, 0.86);
  const thumb = await resizeJpeg(image, 480, 0.78);
  const base = source.name.replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 48) || 'reference';
  return {
    file: new File([full.blob], `${base}.jpg`, { type: 'image/jpeg' }),
    thumb: new File([thumb.blob], `${base}-thumb.jpg`, { type: 'image/jpeg' }),
    width: image.naturalWidth,
    height: image.naturalHeight,
  };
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
  }, 1000);
}
