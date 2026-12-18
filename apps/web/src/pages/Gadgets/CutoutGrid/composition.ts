export interface CharacterTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
}

export interface GridCell {
  index: number;
  row: number;
  col: number;
  label: string;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface GridGeometry {
  width: number;
  height: number;
  gridW: number;
  gridH: number;
  xs: [number, number, number, number];
  ys: [number, number, number, number];
  cells: GridCell[];
}

export interface OutputSize {
  width: number;
  height: number;
  scale: number;
}

export interface OutputTile {
  index: number;
  row: number;
  col: number;
  label: string;
  width: number;
  height: number;
}

export const EMPTY_TRANSFORM: CharacterTransform = {
  offsetX: 0,
  offsetY: 0,
  scale: 1,
};

export function getGridGeometry(width: number, height: number): GridGeometry {
  const gridW = Math.max(1, Math.floor(width / 3));
  const gridH = Math.max(1, Math.floor(height / 3));
  const xs: [number, number, number, number] = [
    0,
    gridW,
    gridW * 2,
    width,
  ];
  const ys: [number, number, number, number] = [
    0,
    gridH,
    gridH * 2,
    height,
  ];
  const cells: GridCell[] = [];

  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const index = row * 3 + col;
      cells.push({
        index,
        row,
        col,
        label: `第 ${index + 1} 格`,
        sx: xs[col],
        sy: ys[row],
        sw: xs[col + 1] - xs[col],
        sh: ys[row + 1] - ys[row],
      });
    }
  }

  return {
    width,
    height,
    gridW,
    gridH,
    xs,
    ys,
    cells,
  };
}

export function calculateOutputSize(
  width: number,
  height: number,
  maxLongEdge: number
): OutputSize {
  const longest = Math.max(width, height, 1);
  const scale =
    maxLongEdge > 0 ? Math.min(1, maxLongEdge / longest) : 1;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scale,
  };
}

/**
 * Nine-grid output boundaries are rounded once in full-output coordinates.
 * Adjacent tiles share the exact same rounded edge, so stitching all nine
 * images produces the same output dimensions as the single-image mode.
 */
export function getOutputTiles(
  geometry: GridGeometry,
  outputWidth: number,
  outputHeight: number
): OutputTile[] {
  const outXs = [
    0,
    Math.round((geometry.xs[1] * outputWidth) / geometry.width),
    Math.round((geometry.xs[2] * outputWidth) / geometry.width),
    outputWidth,
  ];
  const outYs = [
    0,
    Math.round((geometry.ys[1] * outputHeight) / geometry.height),
    Math.round((geometry.ys[2] * outputHeight) / geometry.height),
    outputHeight,
  ];
  const safeXs = makeSafeOutputBounds(outXs);
  const safeYs = makeSafeOutputBounds(outYs);

  return geometry.cells.map((cell) => ({
    index: cell.index,
    row: cell.row,
    col: cell.col,
    label: cell.label,
    width: Math.max(1, safeXs[cell.col + 1] - safeXs[cell.col]),
    height: Math.max(1, safeYs[cell.row + 1] - safeYs[cell.row]),
  }));
}

export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  watermark: Api.GadgetExport.Watermark | null | undefined
) {
  if (!watermark?.enabled) return;
  const text = String(watermark.text || '').trim();
  if (!text) return;

  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  if (width < 2 || height < 2) return;

  const opacity = Math.min(1, Math.max(0, Number(watermark.opacity) || 0));
  if (opacity <= 0) return;

  const minSide = Math.min(width, height);
  const padding = Math.max(8, Math.round(minSide * 0.028));
  const baseFontSize = Math.max(10, Math.round(minSide * 0.034));
  const maxTextWidth = Math.max(1, width - padding * 2);
  const fontFamily =
    '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", system-ui, sans-serif';
  const x = width - padding;
  const y = height - padding;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.font = `600 ${baseFontSize}px ${fontFamily}`;
  const measured = ctx.measureText(text).width;
  const fittedFontSize =
    measured > maxTextWidth
      ? Math.max(
          8,
          Math.floor((baseFontSize * maxTextWidth) / Math.max(measured, 1))
        )
      : baseFontSize;
  ctx.font = `600 ${fittedFontSize}px ${fontFamily}`;
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, fittedFontSize * 0.09);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.52)';
  ctx.fillStyle = '#ffffff';
  ctx.strokeText(text, x, y, maxTextWidth);
  ctx.fillText(text, x, y, maxTextWidth);
  ctx.restore();
}

function makeSafeOutputBounds(values: number[]) {
  const lastIndex = values.length - 1;
  const max = values[lastIndex];
  const result = values.slice();
  result[0] = 0;
  result[lastIndex] = max;
  for (let index = 1; index < lastIndex; index += 1) {
    const remaining = lastIndex - index;
    const previous = result[index - 1];
    result[index] = Math.min(
      max - remaining,
      Math.max(previous + 1, result[index])
    );
  }
  return result;
}
