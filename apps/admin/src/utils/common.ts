/** 判断是否为空 */
export function isNotNull(value: any) {
  return value !== undefined && value !== null && value !== '';
}

/** 判断是否为空 */
export function isNull(value: any) {
  return value === undefined || value === null || value === '';
}

/**
 *
 * @param url 需要下载图片的路径
 * @param fileName 下载图片文件名
 * @param type 图片格式
 */
export const downloadImage = async (url: string, fileName: string, type: string) => {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = async function () {
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("无法获取画布上下文");
    }

    ctx.drawImage(img, 0, 0);

    const dataURL = canvas.toDataURL(type);
    const link = document.createElement("a");
    link.download = fileName;
    link.href = dataURL;
    link.click();
  };
  img.src = url;
}
