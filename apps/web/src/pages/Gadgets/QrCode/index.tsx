import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, TextArea, Toast } from '@douyinfe/semi-ui';
import {
  IconDownload,
  IconGridStroked,
  IconImage,
  IconRefresh,
  IconUpload,
} from '@douyinfe/semi-icons';
import QRCode from 'qrcode';
import { JwtHelper } from '@/utils/jwt';
import { getToken } from '@/utils/storage';
import {
  MAX_IMAGE_BYTES,
  compressCanvas,
  compressImageFile,
  downloadBlob,
  formatFileSize,
  loadImage,
} from '../imageTools';
import '../gadgets-common.scss';
import './qr-code.scss';

type ModuleStyle = 'square' | 'rounded' | 'dots';
type QrBackgroundId =
  | 'plain'
  | 'sunset'
  | 'mint'
  | 'ocean'
  | 'cream'
  | 'midnight'
  | 'custom';
type QrExportFormat = 'png' | 'jpeg';
type QrExportSize = 1024 | 1536 | 2048;
type LogoShape = 'rounded' | 'circle';

interface QrDesignState {
  text: string;
  moduleStyle: ModuleStyle;
  darkColor: string;
  lightColor: string;
  gradientEnabled: boolean;
  gradientEndColor: string;
  backgroundId: QrBackgroundId;
  exportSize: QrExportSize;
  exportFormat: QrExportFormat;
  logoShape: LogoShape;
  customBackground: string;
  logo: string;
}

interface ExportMeta {
  width: number;
  height: number;
  bytes: number;
  mime: string;
  compressed: boolean;
}

interface QrRenderMeta {
  modules: number;
  errorCorrection: 'Q' | 'H';
}

const STORAGE_PREFIX = 'fishdream:gadget:qr:v1:';

const DEFAULT_DESIGN: QrDesignState = {
  text: 'https://tools.fishdream.xyz:10443',
  moduleStyle: 'rounded',
  darkColor: '#111827',
  lightColor: '#ffffff',
  gradientEnabled: true,
  gradientEndColor: '#0f766e',
  backgroundId: 'cream',
  exportSize: 1536,
  exportFormat: 'png',
  logoShape: 'rounded',
  customBackground: '',
  logo: '',
};

const COLOR_SCHEMES = [
  { name: '经典黑', dark: '#111827', light: '#ffffff', end: '#334155' },
  { name: '森林绿', dark: '#0b4f3a', light: '#f7fff9', end: '#1c8c63' },
  { name: '莓果红', dark: '#7f1d3f', light: '#fff7fa', end: '#c43f5e' },
  { name: '深咖金', dark: '#3d2b1f', light: '#fffaf1', end: '#9a682e' },
  { name: '极光紫', dark: '#35236f', light: '#fbf8ff', end: '#8b5cf6' },
];

const BACKGROUND_PRESETS: Array<{
  id: Exclude<QrBackgroundId, 'custom'>;
  name: string;
  preview: string;
}> = [
  {
    id: 'plain',
    name: '极简',
    preview: 'linear-gradient(145deg, #f7f8fa, #dce5ef)',
  },
  {
    id: 'sunset',
    name: '落日',
    preview: 'linear-gradient(145deg, #ffd6a5, #ff8f70 52%, #6a4c93)',
  },
  {
    id: 'mint',
    name: '薄荷',
    preview: 'linear-gradient(145deg, #e0f7ef, #9ee3c8 52%, #3b9e86)',
  },
  {
    id: 'ocean',
    name: '海盐',
    preview: 'linear-gradient(145deg, #e7f4ff, #8ac3ef 52%, #315f9a)',
  },
  {
    id: 'cream',
    name: '奶油',
    preview: 'linear-gradient(145deg, #fffaf0, #f3dfc0 52%, #d8b887)',
  },
  {
    id: 'midnight',
    name: '午夜',
    preview: 'linear-gradient(145deg, #0b1224, #1b2c57 52%, #422d72)',
  },
];

const EXPORT_SIZES: QrExportSize[] = [1024, 1536, 2048];

const QrCodePage: React.FC = () => {
  const [design, setDesign] = useState<QrDesignState>(loadDesign);
  const [renderError, setRenderError] = useState('');
  const [renderMeta, setRenderMeta] = useState<QrRenderMeta | null>(null);
  const [exporting, setExporting] = useState(false);
  const [uploadingBackground, setUploadingBackground] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [lastExport, setLastExport] = useState<ExportMeta | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const renderVersionRef = useRef(0);
  const imageCacheRef = useRef(new Map<string, Promise<HTMLImageElement>>());

  const contrast = useMemo(() => {
    const dark = contrastRatio(design.darkColor, design.lightColor);
    const end = design.gradientEnabled
      ? contrastRatio(design.gradientEndColor, design.lightColor)
      : dark;
    return Math.min(dark, end);
  }, [
    design.darkColor,
    design.gradientEnabled,
    design.gradientEndColor,
    design.lightColor,
  ]);

  const contrastWarning = design.text.trim() && contrast < 3.5;
  const charCount = Array.from(design.text).length;

  useEffect(() => {
    const timer = window.setTimeout(() => saveDesign(design), 220);
    return () => window.clearTimeout(timer);
  }, [design]);

  useEffect(() => {
    const version = ++renderVersionRef.current;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const timer = window.setTimeout(async () => {
      setLastExport(null);
      if (!design.text.trim()) {
        clearCanvas(canvas);
        setRenderError('');
        setRenderMeta(null);
        return;
      }
      try {
        const background =
          design.backgroundId === 'custom' && design.customBackground
            ? await getCachedImage(
                imageCacheRef.current,
                design.customBackground
              )
            : null;
        const logo = design.logo
          ? await getCachedImage(imageCacheRef.current, design.logo)
          : null;
        if (version !== renderVersionRef.current) return;
        const meta = renderQrCanvas(canvas, design, background, logo);
        setRenderMeta(meta);
        setRenderError('');
      } catch (error) {
        clearCanvas(canvas);
        setRenderError(friendlyQrError(error));
        setRenderMeta(null);
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [design]);

  const updateDesign = <K extends keyof QrDesignState>(
    key: K,
    value: QrDesignState[K]
  ) => {
    setDesign((current) => ({ ...current, [key]: value }));
  };

  const applyColorScheme = (scheme: (typeof COLOR_SCHEMES)[number]) => {
    setDesign((current) => ({
      ...current,
      darkColor: scheme.dark,
      lightColor: scheme.light,
      gradientEndColor: scheme.end,
    }));
  };

  const handleBackgroundFile = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadingBackground(true);
    try {
      const result = await compressImageFile(file, {
        maxDimension: 1600,
        mime: 'image/jpeg',
        maxBytes: Math.round(1.35 * 1024 * 1024),
        backgroundFill: '#ffffff',
      });
      setDesign((current) => ({
        ...current,
        customBackground: result.dataUrl,
        backgroundId: 'custom',
      }));
      Toast.success(`背景图已处理 · ${formatFileSize(result.bytes)}`);
    } catch (error) {
      Toast.error(errorMessage(error));
    } finally {
      setUploadingBackground(false);
    }
  };

  const handleLogoFile = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploadingLogo(true);
    try {
      const result = await compressImageFile(file, {
        maxDimension: 512,
        mime: 'image/png',
        maxBytes: 450 * 1024,
      });
      updateDesign('logo', result.dataUrl);
      Toast.success(`中间图片已处理 · ${formatFileSize(result.bytes)}`);
    } catch (error) {
      Toast.error(errorMessage(error));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleDownload = async () => {
    if (!design.text.trim()) {
      Toast.warning('请先输入文字或链接');
      return;
    }
    setExporting(true);
    try {
      const background =
        design.backgroundId === 'custom' && design.customBackground
          ? await getCachedImage(
              imageCacheRef.current,
              design.customBackground
            )
          : null;
      const logo = design.logo
        ? await getCachedImage(imageCacheRef.current, design.logo)
        : null;
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = design.exportSize;
      exportCanvas.height = design.exportSize;
      renderQrCanvas(exportCanvas, design, background, logo);
      const mime =
        design.exportFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
      const result = await compressCanvas(exportCanvas, {
        mime,
        maxBytes: MAX_IMAGE_BYTES,
      });
      const extension = result.mime.includes('jpeg') ? 'jpg' : 'png';
      downloadBlob(result.blob, `qrcode-${Date.now()}.${extension}`);
      setLastExport({
        width: result.width,
        height: result.height,
        bytes: result.bytes,
        mime: result.mime,
        compressed: result.compressed,
      });
      Toast.success(
        result.compressed
          ? `已自动压缩：${result.width}×${result.height} · ${formatFileSize(
              result.bytes
            )}`
          : `二维码已导出 · ${formatFileSize(result.bytes)}`
      );
    } catch (error) {
      Toast.error(friendlyQrError(error));
    } finally {
      setExporting(false);
    }
  };

  const resetDesign = () => {
    setDesign({ ...DEFAULT_DESIGN });
    setRenderError('');
    Toast.success('已恢复默认设计');
  };

  return (
    <div className="gadgets-page qr-page">
      <div className="gadgets-shell">
        <header className="gadgets-header">
          <div className="gadgets-header__title">
            <div className="gadgets-header__icon">
              <IconGridStroked />
            </div>
            <div>
              <h1>二维码生成</h1>
              <p>输入文字或链接，自由设计颜色、码点、背景和中间图片。</p>
            </div>
          </div>
          <span className="gadgets-badge">本地生成 · 导出自动压缩至 2MB 内</span>
        </header>

        <div className="qr-workspace">
          <aside className="gadgets-card gadgets-panel qr-controls">
            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>二维码内容</strong>
                <span>{charCount} 字</span>
              </div>
              <TextArea
                value={design.text}
                onChange={(value) => updateDesign('text', value)}
                placeholder="输入网址、文字、联系方式或任何内容"
                autosize={{ minRows: 3, maxRows: 6 }}
                maxCount={1000}
              />
              <p className="gadgets-hint qr-section-tip">
                内容越短，二维码越清晰；带中间图片时会自动使用更高纠错等级。
              </p>
            </section>

            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>配色方案</strong>
                <span>保证码点与底板有足够对比</span>
              </div>
              <div className="qr-scheme-row">
                {COLOR_SCHEMES.map((scheme) => (
                  <button
                    key={scheme.name}
                    type="button"
                    className={`qr-scheme-dot ${
                      design.darkColor === scheme.dark &&
                      design.lightColor === scheme.light
                        ? 'is-active'
                        : ''
                    }`}
                    title={scheme.name}
                    aria-label={scheme.name}
                    onClick={() => applyColorScheme(scheme)}
                    style={{
                      background: `linear-gradient(135deg, ${scheme.dark} 0 52%, ${scheme.light} 52% 100%)`,
                    }}
                  />
                ))}
              </div>

              <div className="qr-color-grid">
                <label className="qr-color-field">
                  <span>码点颜色</span>
                  <div>
                    <input
                      type="color"
                      value={design.darkColor}
                      onChange={(event) =>
                        updateDesign('darkColor', event.target.value)
                      }
                      aria-label="码点颜色"
                    />
                    <code>{design.darkColor.toUpperCase()}</code>
                  </div>
                </label>
                <label className="qr-color-field">
                  <span>底板颜色</span>
                  <div>
                    <input
                      type="color"
                      value={design.lightColor}
                      onChange={(event) =>
                        updateDesign('lightColor', event.target.value)
                      }
                      aria-label="底板颜色"
                    />
                    <code>{design.lightColor.toUpperCase()}</code>
                  </div>
                </label>
              </div>

              <button
                type="button"
                className={`qr-toggle-row ${
                  design.gradientEnabled ? 'is-active' : ''
                }`}
                onClick={() =>
                  updateDesign('gradientEnabled', !design.gradientEnabled)
                }
              >
                <span>
                  <strong>渐变码点</strong>
                  <small>让二维码颜色从深到浅自然过渡</small>
                </span>
                <i aria-hidden="true" />
              </button>

              {design.gradientEnabled ? (
                <label className="qr-color-field qr-color-field--single">
                  <span>渐变结束颜色</span>
                  <div>
                    <input
                      type="color"
                      value={design.gradientEndColor}
                      onChange={(event) =>
                        updateDesign('gradientEndColor', event.target.value)
                      }
                      aria-label="渐变结束颜色"
                    />
                    <code>{design.gradientEndColor.toUpperCase()}</code>
                  </div>
                </label>
              ) : null}
            </section>

            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>码点样式</strong>
                <span>三种风格均可正常扫码</span>
              </div>
              <div className="gadgets-segmented">
                {(
                  [
                    ['square', '方形'],
                    ['rounded', '圆角'],
                    ['dots', '圆点'],
                  ] as Array<[ModuleStyle, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={design.moduleStyle === value ? 'is-active' : ''}
                    onClick={() => updateDesign('moduleStyle', value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>

            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>背景主题</strong>
                {design.customBackground ? (
                  <button
                    type="button"
                    className="qr-text-action"
                    onClick={() =>
                      setDesign((current) => ({
                        ...current,
                        customBackground: '',
                        backgroundId:
                          current.backgroundId === 'custom'
                            ? 'cream'
                            : current.backgroundId,
                      }))
                    }
                  >
                    清除背景图
                  </button>
                ) : null}
              </div>
              <div className="qr-bg-grid">
                {BACKGROUND_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`qr-bg-tile ${
                      design.backgroundId === preset.id ? 'is-active' : ''
                    }`}
                    onClick={() => updateDesign('backgroundId', preset.id)}
                  >
                    <span
                      className="qr-bg-swatch"
                      style={{ background: preset.preview }}
                    />
                    <small>{preset.name}</small>
                  </button>
                ))}
                <button
                  type="button"
                  className={`qr-bg-tile qr-bg-tile--upload ${
                    design.backgroundId === 'custom' ? 'is-active' : ''
                  }`}
                  disabled={uploadingBackground}
                  onClick={() => backgroundInputRef.current?.click()}
                >
                  <span
                    className="qr-bg-swatch"
                    style={
                      design.customBackground
                        ? {
                            backgroundImage: `url("${design.customBackground}")`,
                            backgroundSize: 'cover',
                            backgroundPosition: 'center',
                          }
                        : undefined
                    }
                  >
                    {!design.customBackground ? <IconUpload /> : null}
                  </span>
                  <small>{uploadingBackground ? '处理中' : '上传背景'}</small>
                </button>
              </div>
              <input
                ref={backgroundInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleBackgroundFile}
              />
            </section>

            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>中间小图片</strong>
                <span>自动提升到 H 级纠错</span>
              </div>

              {design.logo ? (
                <div className="qr-logo-card">
                  <img src={design.logo} alt="二维码中间图片" />
                  <div>
                    <strong>已添加中间图片</strong>
                    <small>建议使用简洁 Logo 或头像</small>
                    <div className="qr-logo-actions">
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        disabled={uploadingLogo}
                      >
                        {uploadingLogo ? '处理中…' : '更换'}
                      </button>
                      <button
                        type="button"
                        className="is-danger"
                        onClick={() => updateDesign('logo', '')}
                      >
                        移除
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="gadgets-upload-zone qr-logo-upload"
                  disabled={uploadingLogo}
                  onClick={() => logoInputRef.current?.click()}
                >
                  <IconImage size="large" />
                  <strong>{uploadingLogo ? '正在压缩图片…' : '上传中间图片'}</strong>
                  <span>支持 PNG / JPG / WebP，自动压缩到 512px 内</span>
                </button>
              )}
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleLogoFile}
              />

              {design.logo ? (
                <div className="gadgets-segmented qr-logo-shape">
                  {(
                    [
                      ['rounded', '圆角方形'],
                      ['circle', '圆形'],
                    ] as Array<[LogoShape, string]>
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={design.logoShape === value ? 'is-active' : ''}
                      onClick={() => updateDesign('logoShape', value)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : null}
            </section>

            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>导出设置</strong>
                <span>超过 2MB 会自动压缩尺寸</span>
              </div>
              <div className="gadgets-segmented">
                {EXPORT_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={design.exportSize === size ? 'is-active' : ''}
                    onClick={() => updateDesign('exportSize', size)}
                  >
                    {size}px
                  </button>
                ))}
              </div>
              <div className="gadgets-segmented qr-format-row">
                {(
                  [
                    ['png', 'PNG 无损'],
                    ['jpeg', 'JPG 更小'],
                  ] as Array<[QrExportFormat, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={design.exportFormat === value ? 'is-active' : ''}
                    onClick={() => updateDesign('exportFormat', value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>
          </aside>

          <section className="gadgets-card qr-preview-panel">
            <div className="qr-preview-head">
              <div>
                <span className="qr-eyebrow">LIVE PREVIEW</span>
                <strong>实时预览</strong>
              </div>
              <span className="qr-export-limit">≤ 2MB</span>
            </div>

            <div className="qr-stage">
              <canvas
                ref={previewCanvasRef}
                width={720}
                height={720}
                aria-label="二维码实时预览"
              />
              {!design.text.trim() ? (
                <div className="qr-empty-overlay">
                  <IconGridStroked size="extra-large" />
                  <strong>输入内容后生成二维码</strong>
                  <span>支持网址、文字、联系方式等</span>
                </div>
              ) : null}
            </div>

            {renderError ? (
              <div className="gadgets-alert qr-feedback">{renderError}</div>
            ) : null}
            {!renderError && contrastWarning ? (
              <div className="gadgets-alert qr-feedback">
                当前配色对比度偏低，可能影响扫码识别，建议使用更深的码点和更浅的底板。
              </div>
            ) : null}

            <div className="qr-preview-meta">
              <span>
                {renderMeta
                  ? `${renderMeta.modules}×${renderMeta.modules} 模块`
                  : '等待生成'}
              </span>
              <span>
                {renderMeta
                  ? `纠错等级 ${renderMeta.errorCorrection}`
                  : '本地处理'}
              </span>
              <span>
                {design.exportSize}×{design.exportSize}
              </span>
            </div>

            <div className="qr-export-row">
              <Button
                type="primary"
                size="large"
                icon={<IconDownload />}
                loading={exporting}
                disabled={!design.text.trim()}
                onClick={handleDownload}
              >
                下载二维码
              </Button>
              <Button
                size="large"
                icon={<IconRefresh />}
                onClick={resetDesign}
              >
                恢复默认
              </Button>
            </div>

            <p className="qr-output-note">
              {lastExport
                ? `最近导出：${lastExport.width}×${lastExport.height} · ${formatFileSize(
                    lastExport.bytes
                  )}${lastExport.compressed ? ' · 已自动压缩' : ''}`
                : '导出的二维码会自动压缩，确保文件不超过 2MB。'}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

function renderQrCanvas(
  canvas: HTMLCanvasElement,
  design: QrDesignState,
  backgroundImage: HTMLImageElement | null,
  logoImage: HTMLImageElement | null
): QrRenderMeta {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('当前浏览器无法创建二维码画布');
  const size = canvas.width;
  context.clearRect(0, 0, size, size);

  drawBackground(context, size, design, backgroundImage);

  const text = design.text.trim();
  if (!text) return { modules: 0, errorCorrection: 'Q' };

  const errorCorrection: 'Q' | 'H' = design.logo ? 'H' : 'Q';
  let matrix: ReturnType<typeof QRCode.create>['modules'];
  try {
    matrix = QRCode.create(text, {
      errorCorrectionLevel: errorCorrection,
    }).modules;
  } catch (error) {
    throw new Error(friendlyQrError(error));
  }

  const cells = matrix.size;
  const cardSize = Math.round(size * 0.82);
  const cardX = Math.round((size - cardSize) / 2);
  const cardY = cardX;
  const cardRadius = Math.round(size * 0.06);

  context.save();
  context.shadowColor = 'rgba(15, 23, 42, 0.24)';
  context.shadowBlur = size * 0.022;
  context.shadowOffsetY = size * 0.009;
  roundedRectPath(context, cardX, cardY, cardSize, cardSize, cardRadius);
  context.fillStyle = design.lightColor;
  context.fill();
  context.restore();

  context.save();
  roundedRectPath(
    context,
    cardX + 0.5,
    cardY + 0.5,
    cardSize - 1,
    cardSize - 1,
    cardRadius
  );
  context.strokeStyle = 'rgba(15, 23, 42, 0.08)';
  context.lineWidth = Math.max(1, size * 0.0015);
  context.stroke();
  context.restore();

  const quietModules = 4;
  const moduleSize = cardSize / (cells + quietModules * 2);
  const originX = cardX + quietModules * moduleSize;
  const originY = cardY + quietModules * moduleSize;
  const darkFill = createDarkFill(context, design, cardX, cardY, cardSize);

  for (let row = 0; row < cells; row += 1) {
    for (let col = 0; col < cells; col += 1) {
      if (isFinderCell(row, col, cells) || !matrix.get(row, col)) continue;
      drawModule(
        context,
        originX + col * moduleSize,
        originY + row * moduleSize,
        moduleSize,
        design.moduleStyle,
        darkFill
      );
    }
  }

  const finderPositions: Array<[number, number]> = [
    [0, 0],
    [0, cells - 7],
    [cells - 7, 0],
  ];
  finderPositions.forEach(([row, col]) => {
    drawFinderPattern(
      context,
      originX + col * moduleSize,
      originY + row * moduleSize,
      moduleSize,
      design.moduleStyle,
      darkFill,
      design.lightColor
    );
  });

  if (logoImage) {
    const qrArea = cells * moduleSize;
    const plateSize = qrArea * 0.23;
    const plateX = (size - plateSize) / 2;
    const plateY = (size - plateSize) / 2;
    const plateRadius =
      design.logoShape === 'circle' ? plateSize / 2 : plateSize * 0.22;

    context.save();
    context.shadowColor = 'rgba(15, 23, 42, 0.2)';
    context.shadowBlur = size * 0.016;
    context.shadowOffsetY = size * 0.005;
    roundedRectPath(context, plateX, plateY, plateSize, plateSize, plateRadius);
    context.fillStyle = design.lightColor;
    context.fill();
    context.restore();

    const padding = plateSize * 0.085;
    const innerSize = plateSize - padding * 2;
    const innerX = (size - innerSize) / 2;
    const innerY = (size - innerSize) / 2;

    context.save();
    if (design.logoShape === 'circle') {
      context.beginPath();
      context.arc(size / 2, size / 2, innerSize / 2, 0, Math.PI * 2);
      context.clip();
    } else {
      roundedRectPath(
        context,
        innerX,
        innerY,
        innerSize,
        innerSize,
        innerSize * 0.16
      );
      context.clip();
    }
    drawImageCover(context, logoImage, innerX, innerY, innerSize, innerSize);
    context.restore();
  }

  return { modules: cells, errorCorrection };
}

function drawBackground(
  context: CanvasRenderingContext2D,
  size: number,
  design: QrDesignState,
  backgroundImage: HTMLImageElement | null
) {
  if (design.backgroundId === 'custom' && backgroundImage) {
    drawImageCover(context, backgroundImage, 0, 0, size, size);
    context.fillStyle = 'rgba(15, 23, 42, 0.06)';
    context.fillRect(0, 0, size, size);
    return;
  }

  const gradient = context.createLinearGradient(0, 0, size, size);
  switch (design.backgroundId) {
    case 'sunset':
      gradient.addColorStop(0, '#ffd6a5');
      gradient.addColorStop(0.52, '#ff8f70');
      gradient.addColorStop(1, '#6a4c93');
      break;
    case 'mint':
      gradient.addColorStop(0, '#e0f7ef');
      gradient.addColorStop(0.52, '#9ee3c8');
      gradient.addColorStop(1, '#3b9e86');
      break;
    case 'ocean':
      gradient.addColorStop(0, '#e7f4ff');
      gradient.addColorStop(0.52, '#8ac3ef');
      gradient.addColorStop(1, '#315f9a');
      break;
    case 'cream':
      gradient.addColorStop(0, '#fffaf0');
      gradient.addColorStop(0.52, '#f3dfc0');
      gradient.addColorStop(1, '#d8b887');
      break;
    case 'midnight':
      gradient.addColorStop(0, '#0b1224');
      gradient.addColorStop(0.52, '#1b2c57');
      gradient.addColorStop(1, '#422d72');
      break;
    default:
      gradient.addColorStop(0, '#f7f8fa');
      gradient.addColorStop(1, '#dce5ef');
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);

  if (design.backgroundId === 'midnight') {
    for (let index = 0; index < 28; index += 1) {
      const x = pseudoRandom(index * 3 + 1) * size;
      const y = pseudoRandom(index * 3 + 2) * size;
      const radius = size * (0.0015 + pseudoRandom(index * 3 + 3) * 0.003);
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = `rgba(255,255,255,${
        0.25 + pseudoRandom(index + 9) * 0.45
      })`;
      context.fill();
    }
  } else {
    context.save();
    context.globalAlpha = 0.16;
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(size * 0.12, size * 0.15, size * 0.17, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(size * 0.9, size * 0.82, size * 0.23, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
}

function createDarkFill(
  context: CanvasRenderingContext2D,
  design: QrDesignState,
  x: number,
  y: number,
  size: number
) {
  if (!design.gradientEnabled) return design.darkColor;
  const gradient = context.createLinearGradient(x, y, x + size, y + size);
  gradient.addColorStop(0, design.darkColor);
  gradient.addColorStop(1, design.gradientEndColor);
  return gradient;
}

function drawModule(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  style: ModuleStyle,
  fill: string | CanvasGradient
) {
  context.fillStyle = fill;
  if (style === 'square') {
    context.fillRect(x, y, size + 0.35, size + 0.35);
    return;
  }
  if (style === 'rounded') {
    const gap = size * 0.08;
    roundedRectPath(
      context,
      x + gap / 2,
      y + gap / 2,
      size - gap,
      size - gap,
      (size - gap) * 0.28
    );
    context.fill();
    return;
  }
  context.beginPath();
  context.arc(x + size / 2, y + size / 2, size * 0.39, 0, Math.PI * 2);
  context.fill();
}

function drawFinderPattern(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  style: ModuleStyle,
  fill: string | CanvasGradient,
  lightColor: string
) {
  if (style === 'dots') {
    context.fillStyle = fill;
    context.beginPath();
    context.arc(x + size * 3.5, y + size * 3.5, size * 3.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = lightColor;
    context.beginPath();
    context.arc(x + size * 3.5, y + size * 3.5, size * 2.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = fill;
    context.beginPath();
    context.arc(x + size * 3.5, y + size * 3.5, size * 1.5, 0, Math.PI * 2);
    context.fill();
    return;
  }

  const outerRadius = style === 'rounded' ? size * 1.7 : 0;
  const middleRadius = style === 'rounded' ? size * 1.15 : 0;
  const innerRadius = style === 'rounded' ? size * 0.72 : 0;

  context.fillStyle = fill;
  if (outerRadius) {
    roundedRectPath(context, x, y, size * 7, size * 7, outerRadius);
    context.fill();
  } else {
    context.fillRect(x, y, size * 7, size * 7);
  }

  context.fillStyle = lightColor;
  if (middleRadius) {
    roundedRectPath(
      context,
      x + size,
      y + size,
      size * 5,
      size * 5,
      middleRadius
    );
    context.fill();
  } else {
    context.fillRect(x + size, y + size, size * 5, size * 5);
  }

  context.fillStyle = fill;
  if (innerRadius) {
    roundedRectPath(
      context,
      x + size * 2,
      y + size * 2,
      size * 3,
      size * 3,
      innerRadius
    );
    context.fill();
  } else {
    context.fillRect(x + size * 2, y + size * 2, size * 3, size * 3);
  }
}

function isFinderCell(row: number, col: number, size: number) {
  return (
    (row < 7 && col < 7) ||
    (row < 7 && col >= size - 7) ||
    (row >= size - 7 && col < 7)
  );
}

function roundedRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + width, y, x + width, y + height, r);
  context.arcTo(x + width, y + height, x, y + height, r);
  context.arcTo(x, y + height, x, y, r);
  context.arcTo(x, y, x + width, y, r);
  context.closePath();
}

function drawImageCover(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number
) {
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  if (!sourceWidth || !sourceHeight) return;
  const sourceRatio = sourceWidth / sourceHeight;
  const targetRatio = width / height;
  let sx = 0;
  let sy = 0;
  let sw = sourceWidth;
  let sh = sourceHeight;
  if (sourceRatio > targetRatio) {
    sw = sourceHeight * targetRatio;
    sx = (sourceWidth - sw) / 2;
  } else {
    sh = sourceWidth / targetRatio;
    sy = (sourceHeight - sh) / 2;
  }
  context.drawImage(image, sx, sy, sw, sh, x, y, width, height);
}

function clearCanvas(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
}

function getCachedImage(
  cache: Map<string, Promise<HTMLImageElement>>,
  src: string
) {
  const cached = cache.get(src);
  if (cached) return cached;
  const promise = loadImage(src).catch((error) => {
    cache.delete(src);
    throw error;
  });
  cache.set(src, promise);
  return promise;
}

function pseudoRandom(seed: number) {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function contrastRatio(first: string, second: string) {
  const a = relativeLuminance(first);
  const b = relativeLuminance(second);
  if (a === null || b === null) return 21;
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

function relativeLuminance(color: string) {
  const rgb = parseColor(color);
  if (!rgb) return null;
  const channels = rgb.map((value) => {
    const normalized = value / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : Math.pow((normalized + 0.055) / 1.055, 2.4);
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function parseColor(color: string) {
  const value = color.trim().replace('#', '');
  if (/^[0-9a-f]{3}$/i.test(value)) {
    return value.split('').map((part) => parseInt(part + part, 16));
  }
  if (/^[0-9a-f]{6}$/i.test(value)) {
    return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
  }
  return null;
}

function friendlyQrError(error: unknown) {
  const message = errorMessage(error);
  if (
    /too big|too large|amount of data|codewords/i.test(message) ||
    message.includes('过长')
  ) {
    return '二维码内容过长，请缩短文字或移除中间图片后再试';
  }
  return message;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '操作失败，请稍后重试';
}

function loadDesign(): QrDesignState {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return { ...DEFAULT_DESIGN };
    const parsed = JSON.parse(raw) as Partial<QrDesignState>;
    return {
      ...DEFAULT_DESIGN,
      ...parsed,
      text: typeof parsed.text === 'string' ? parsed.text : DEFAULT_DESIGN.text,
      gradientEnabled:
        typeof parsed.gradientEnabled === 'boolean'
          ? parsed.gradientEnabled
          : DEFAULT_DESIGN.gradientEnabled,
      moduleStyle: ['square', 'rounded', 'dots'].includes(
        String(parsed.moduleStyle)
      )
        ? (parsed.moduleStyle as ModuleStyle)
        : DEFAULT_DESIGN.moduleStyle,
      backgroundId: [
        'plain',
        'sunset',
        'mint',
        'ocean',
        'cream',
        'midnight',
        'custom',
      ].includes(String(parsed.backgroundId))
        ? (parsed.backgroundId as QrBackgroundId)
        : DEFAULT_DESIGN.backgroundId,
      exportFormat: parsed.exportFormat === 'jpeg' ? 'jpeg' : 'png',
      exportSize: EXPORT_SIZES.includes(Number(parsed.exportSize) as QrExportSize)
        ? (Number(parsed.exportSize) as QrExportSize)
        : DEFAULT_DESIGN.exportSize,
      logoShape: parsed.logoShape === 'circle' ? 'circle' : 'rounded',
    };
  } catch {
    return { ...DEFAULT_DESIGN };
  }
}

function saveDesign(design: QrDesignState) {
  const key = storageKey();
  try {
    localStorage.setItem(key, JSON.stringify(design));
  } catch {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ ...design, customBackground: '', logo: '' })
      );
    } catch {
      // 浏览器存储不可用时仍可继续设计并下载。
    }
  }
}

function storageKey() {
  const token = getToken();
  if (!token) return `${STORAGE_PREFIX}anonymous`;
  try {
    const payload = JwtHelper.decode(token.replace(/^Bearer\s+/i, ''));
    return `${STORAGE_PREFIX}${String(payload.userId ?? payload.sub ?? 'anonymous')}`;
  } catch {
    return `${STORAGE_PREFIX}anonymous`;
  }
}

export default QrCodePage;
