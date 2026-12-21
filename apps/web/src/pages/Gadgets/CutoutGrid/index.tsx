import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Button, Tag, Toast } from '@douyinfe/semi-ui';
import {
  IconArrowRight,
  IconCrownStroked,
  IconDownload,
  IconExport,
  IconGridSquare,
  IconImage,
  IconRefresh,
  IconUpload,
} from '@douyinfe/semi-icons';
import { useNavigate } from 'react-router-dom';
import { zip } from 'fflate';
import {
  authorizeGadgetExport,
  confirmGadgetExport,
  fetchGadgetExportMe,
} from '@/api/GadgetExport';
import type {
  CutoutDevice,
  CutoutWorkerRequest,
  CutoutWorkerResponse,
} from './workerProtocol';
import { useAuthed } from '@/hooks/useAuthState';
import {
  EMPTY_TRANSFORM,
  calculateOutputSize,
  drawWatermark,
  getGridGeometry,
  getOutputTiles,
  type CharacterTransform,
  type GridGeometry,
} from './composition';
import {
  canvasToBlob,
  formatFileSize,
  loadImageFile,
} from '../imageTools';
import cutoutWorkerUrl from './cutout.worker.ts?worker&url';
import '../gadgets-common.scss';
import './cutout-grid.scss';

type ImageSource = ImageBitmap | HTMLImageElement;
type ExportMode = Api.GadgetExport.Mode;
type GridExportMode = 'single' | 'nine';
type ExportKind = 'grid' | 'cutout';
type CutoutStatus = 'idle' | 'running' | 'done' | 'error' | 'skipped';

const GUEST_WATERMARK: Api.GadgetExport.Watermark = {
  enabled: false,
  text: '',
  opacity: 0,
};

const GUEST_MEMBER_INFO: Api.GadgetExport.MeResponse = {
  member: {
    isPro: false,
    planName: '游客模式',
    status: 'guest',
    dailyQuota: -1,
    usedToday: 0,
    quotaRemaining: -1,
  },
  maxLongEdge: 0,
  watermark: GUEST_WATERMARK,
  allowZip: true,
  freePolicy: {
    dailyQuota: -1,
    maxLongEdge: 0,
    watermark: GUEST_WATERMARK,
    allowZip: true,
  },
  memberPolicy: {
    dailyQuota: -1,
    maxLongEdge: 0,
    watermark: GUEST_WATERMARK,
    allowZip: true,
  },
};

interface LoadedOriginal {
  source: ImageSource;
  width: number;
  height: number;
  name: string;
  bytes: number;
}

interface ImageMeta {
  width: number;
  height: number;
  name: string;
  bytes: number;
  warning: string;
}

interface ExportedFile {
  name: string;
  blob: Blob;
  url: string;
  bytes: number;
}

interface ExportResultState {
  mode: ExportMode;
  files: ExportedFile[];
  zipFile: ExportedFile | null;
  width: number;
  height: number;
  watermarked: boolean;
  allowZip: boolean;
}

interface DragState {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startOffsetX: number;
  startOffsetY: number;
  displayWidth: number;
  displayHeight: number;
}

const MAX_FILE_BYTES = 60 * 1024 * 1024;
const LARGE_FILE_BYTES = 20 * 1024 * 1024;
const LARGE_PIXEL_COUNT = 24_000_000;
const MIN_IMAGE_SIDE = 30;

const CutoutGridPage: React.FC = () => {
  const navigate = useNavigate();
  const authed = useAuthed();
  const originalRef = useRef<LoadedOriginal | null>(null);
  const sourceFileRef = useRef<File | null>(null);
  const characterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const transformRef = useRef<CharacterTransform>({ ...EMPTY_TRANSFORM });
  const workerRef = useRef<Worker | null>(null);
  const workerBlobUrlRef = useRef<string | null>(null);
  const cutoutJobRef = useRef(0);
  const uploadSequenceRef = useRef(0);
  const mainCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeCanvasRef = useRef<HTMLCanvasElement>(null);
  const dragStateRef = useRef<DragState | null>(null);
  const dragFrameRef = useRef<number | null>(null);
  const resultUrlsRef = useRef<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const [imageMeta, setImageMeta] = useState<ImageMeta | null>(null);
  const [loadingImage, setLoadingImage] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [dropActive, setDropActive] = useState(false);
  const [hasCharacter, setHasCharacter] = useState(false);
  const [cutoutStatus, setCutoutStatus] = useState<CutoutStatus>('idle');
  const [cutoutProgress, setCutoutProgress] = useState(0);
  const [cutoutLabel, setCutoutLabel] = useState('');
  const [cutoutError, setCutoutError] = useState('');
  const [cutoutDevice, setCutoutDevice] =
    useState<CutoutDevice | null>(null);
  const [transform, setTransform] = useState<CharacterTransform>({
    ...EMPTY_TRANSFORM,
  });
  const [activeCellIndex, setActiveCellIndex] = useState(4);
  const [dragging, setDragging] = useState(false);
  const [exportMode, setExportMode] =
    useState<GridExportMode>('single');
  const [wantOriginalQuality, setWantOriginalQuality] = useState(false);
  const [wantZip, setWantZip] = useState(true);
  const [memberInfo, setMemberInfo] =
    useState<Api.GadgetExport.MeResponse | null>(null);
  const [memberLoading, setMemberLoading] = useState(true);
  const [memberError, setMemberError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportKind, setExportKind] = useState<ExportKind | null>(
    null
  );
  const [exportStage, setExportStage] = useState('');
  const [exportError, setExportError] = useState('');
  const [authBlocked, setAuthBlocked] = useState<{
    message: string;
    upgradeRequired: boolean;
  } | null>(null);
  const [exportResult, setExportResult] =
    useState<ExportResultState | null>(null);

  const gridGeometry = useMemo<GridGeometry | null>(
    () =>
      imageMeta
        ? getGridGeometry(imageMeta.width, imageMeta.height)
        : null,
    [imageMeta]
  );
  const activeCell = gridGeometry?.cells[activeCellIndex] ?? null;
  const isPortrait =
    Boolean(imageMeta) && imageMeta!.height > imageMeta!.width;

  const loadMemberConfig = useCallback(async () => {
    if (!authed) {
      setMemberInfo(GUEST_MEMBER_INFO);
      setMemberError('');
      setMemberLoading(false);
      return;
    }
    setMemberLoading(true);
    setMemberError('');
    const { data, error } = await fetchGadgetExportMe();
    if (data) {
      setMemberInfo(data);
    } else {
      setMemberInfo(null);
      setMemberError(
        apiErrorMessage(
          error,
          '会员与导出配额信息加载失败，导出时仍会向服务器重新校验。'
        )
      );
    }
    setMemberLoading(false);
  }, [authed]);

  useEffect(() => {
    void loadMemberConfig();
  }, [loadMemberConfig]);

  useEffect(() => {
    return () => {
      cutoutJobRef.current += 1;
      workerRef.current?.terminate();
      workerRef.current = null;
      if (workerBlobUrlRef.current) {
        URL.revokeObjectURL(workerBlobUrlRef.current);
        workerBlobUrlRef.current = null;
      }
      if (dragFrameRef.current !== null) {
        cancelAnimationFrame(dragFrameRef.current);
      }
      resultUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      resultUrlsRef.current = [];
      releaseImageBitmap(originalRef.current?.source);
      originalRef.current = null;
    };
  }, []);

  const stopWorker = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    if (workerBlobUrlRef.current) {
      URL.revokeObjectURL(workerBlobUrlRef.current);
      workerBlobUrlRef.current = null;
    }
  }, []);

  const clearStoredResults = useCallback(() => {
    resultUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    resultUrlsRef.current = [];
    setExportResult(null);
  }, []);

  const startCutout = useCallback(
    async (file: File, jobId: number) => {
      const original = originalRef.current;
      if (!original || jobId !== cutoutJobRef.current) return;

      stopWorker();
      setCutoutStatus('running');
      setCutoutProgress(0);
      setCutoutLabel('正在准备本地抠图…');
      setCutoutError('');
      setCutoutDevice(null);
      setHasCharacter(false);
      characterCanvasRef.current = null;

      const rawPublicPath = String(
        import.meta.env.VITE_IMGLY_PUBLIC_PATH || ''
      ).trim();
      const publicPath = rawPublicPath
        ? rawPublicPath.endsWith('/')
          ? rawPublicPath
          : `${rawPublicPath}/`
        : undefined;

      let worker: Worker;
      try {
        const absoluteWorkerUrl = new URL(
          cutoutWorkerUrl,
          window.location.href
        );
        if (absoluteWorkerUrl.origin === window.location.origin) {
          worker = new Worker(absoluteWorkerUrl.href, {
            type: 'module',
          });
        } else {
          // 静态资源走跨域 CDN 时，Worker 构造器不允许跨域 URL；
          // 与上传切片 Worker 一致，用 Blob 代理 + importScripts 保持同源。
          const blobUrl = URL.createObjectURL(
            new Blob(
              [
                `importScripts(${JSON.stringify(
                  absoluteWorkerUrl.href
                )});\n`,
              ],
              { type: 'application/javascript' }
            )
          );
          workerBlobUrlRef.current = blobUrl;
          try {
            worker = new Worker(blobUrl);
          } catch (error) {
            URL.revokeObjectURL(blobUrl);
            workerBlobUrlRef.current = null;
            throw error;
          }
        }
      } catch {
        setCutoutStatus('error');
        setCutoutError(
          '当前浏览器无法启动本地抠图线程，请更换新版浏览器或选择“跳过抠图仅裁切”。'
        );
        return;
      }
      workerRef.current = worker;

      worker.onmessage = async (
        event: MessageEvent<CutoutWorkerResponse>
      ) => {
        const message = event.data;
        if (!message || message.jobId !== cutoutJobRef.current) return;
        if (message.type === 'progress') {
          setCutoutProgress(message.percent);
          setCutoutLabel(message.label);
          setCutoutDevice(message.device);
          return;
        }
        if (message.type === 'error') {
          stopWorker();
          setCutoutStatus('error');
          setCutoutError(message.message);
          return;
        }

        try {
          const pngBlob = new Blob([message.buffer], {
            type: 'image/png',
          });
          const bitmap = await createImageBitmap(pngBlob);
          if (message.jobId !== cutoutJobRef.current) {
            bitmap.close();
            return;
          }
          const currentOriginal = originalRef.current;
          if (!currentOriginal) {
            bitmap.close();
            return;
          }
          const layer = document.createElement('canvas');
          layer.width = currentOriginal.width;
          layer.height = currentOriginal.height;
          const layerContext = layer.getContext('2d');
          if (!layerContext) {
            bitmap.close();
            throw new Error('无法创建人物透明图层画布');
          }
          layerContext.imageSmoothingEnabled = true;
          layerContext.imageSmoothingQuality = 'high';
          layerContext.drawImage(
            bitmap,
            0,
            0,
            layer.width,
            layer.height
          );
          bitmap.close();
          characterCanvasRef.current = layer;
          setHasCharacter(true);
          setCutoutStatus('done');
          setCutoutProgress(100);
          setCutoutLabel('人物抠图完成');
          setCutoutDevice(message.device);
        } catch (error) {
          stopWorker();
          setCutoutStatus('error');
          setCutoutError(
            error instanceof Error
              ? `透明图层生成失败：${error.message}`
              : '透明图层生成失败，请重试'
          );
        }
      };

      worker.onerror = () => {
        if (jobId !== cutoutJobRef.current) return;
        stopWorker();
        setCutoutStatus('error');
        setCutoutError(
          '本地抠图任务异常中断，请重试或选择“跳过抠图仅裁切”。'
        );
      };

      try {
        const buffer = await file.arrayBuffer();
        if (jobId !== cutoutJobRef.current) return;
        const request: CutoutWorkerRequest = {
          type: 'cutout',
          jobId,
          buffer,
          mimeType: file.type || 'image/jpeg',
          ...(publicPath ? { publicPath } : {}),
        };
        worker.postMessage(request, [buffer]);
      } catch {
        stopWorker();
        setCutoutStatus('error');
        setCutoutError('读取图片数据失败，请重新选择图片。');
      }
    },
    [stopWorker]
  );

  const handleImageFile = useCallback(
    async (file: File) => {
      if (exporting) return;
      if (!isImageFile(file)) {
        setUploadError('请选择 JPG、PNG、WebP 等图片文件。');
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        setUploadError('图片不能超过 60MB，请压缩后再上传。');
        return;
      }

      const uploadSequence = ++uploadSequenceRef.current;
      cutoutJobRef.current += 1;
      stopWorker();
      clearStoredResults();
      setUploadError('');
      setCutoutError('');
      setLoadingImage(true);
      setHasCharacter(false);
      characterCanvasRef.current = null;
      setCutoutStatus('idle');
      setCutoutProgress(0);
      setCutoutLabel('');
      setCutoutDevice(null);
      setTransform({ ...EMPTY_TRANSFORM });
      transformRef.current = { ...EMPTY_TRANSFORM };
      setActiveCellIndex(4);
      setImageMeta(null);

      releaseImageBitmap(originalRef.current?.source);
      originalRef.current = null;

      try {
        const source = await decodeImageFile(file);
        if (uploadSequence !== uploadSequenceRef.current) {
          releaseImageBitmap(source);
          return;
        }
        const width = getImageWidth(source);
        const height = getImageHeight(source);
        if (width < MIN_IMAGE_SIDE || height < MIN_IMAGE_SIDE) {
          releaseImageBitmap(source);
          throw new Error(
            `图片尺寸至少需要 ${MIN_IMAGE_SIDE} × ${MIN_IMAGE_SIDE} 像素`
          );
        }
        const pixelCount = width * height;
        const warning =
          file.size > LARGE_FILE_BYTES || pixelCount > LARGE_PIXEL_COUNT
            ? '这张图片分辨率较高，本地抠图和导出会占用较多内存，处理时间可能较长。'
            : '';

        originalRef.current = {
          source,
          width,
          height,
          name: file.name,
          bytes: file.size,
        };
        sourceFileRef.current = file;
        setImageMeta({
          width,
          height,
          name: file.name,
          bytes: file.size,
          warning,
        });
        setLoadingImage(false);
        const jobId = ++cutoutJobRef.current;
        void startCutout(file, jobId);
      } catch (error) {
        if (uploadSequence !== uploadSequenceRef.current) return;
        releaseImageBitmap(originalRef.current?.source);
        originalRef.current = null;
        sourceFileRef.current = null;
        setImageMeta(null);
        setUploadError(
          error instanceof Error
            ? imageLoadErrorMessage(error.message)
            : '图片读取失败，请转换为 JPG、PNG 或 WebP 后重试。'
        );
      } finally {
        if (uploadSequence === uploadSequenceRef.current) {
          setLoadingImage(false);
        }
      }
    },
    [clearStoredResults, exporting, startCutout, stopWorker]
  );

  /**
   * 两种导出模式唯一合成入口。
   *
   * 单张模式调用一次 composeRegion(ctx, 0, 0, W, H)；
   * 九张模式按 3×3 区域各调用一次 composeRegion(ctx, sx, sy, sw, sh)。
   * 预览、单张导出和九张裁切都必须经过这里，禁止另写裁切合成逻辑。
   */
  const composeRegion = useCallback(
    function composeRegion(
      ctx: CanvasRenderingContext2D,
      sx: number,
      sy: number,
      sw: number,
      sh: number
    ) {
      const original = originalRef.current;
      if (!original || sw <= 0 || sh <= 0) return;

      const targetWidth = ctx.canvas.width;
      const targetHeight = ctx.canvas.height;
      const scaleX = targetWidth / sw;
      const scaleY = targetHeight / sh;

      ctx.clearRect(0, 0, targetWidth, targetHeight);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        original.source,
        sx,
        sy,
        sw,
        sh,
        0,
        0,
        targetWidth,
        targetHeight
      );

      const character = characterCanvasRef.current;
      if (!character) return;

      const current = transformRef.current;
      const characterWidth = original.width * current.scale;
      const characterHeight = original.height * current.scale;
      const characterX =
        original.width / 2 -
        characterWidth / 2 +
        current.offsetX;
      const characterY =
        original.height / 2 -
        characterHeight / 2 +
        current.offsetY;

      ctx.save();
      ctx.drawImage(
        character,
        (characterX - sx) * scaleX,
        (characterY - sy) * scaleY,
        characterWidth * scaleX,
        characterHeight * scaleY
      );
      ctx.restore();
    },
    []
  );

  const drawPreviews = useCallback(() => {
    const original = originalRef.current;
    const mainCanvas = mainCanvasRef.current;
    if (!original || !mainCanvas) return;

    const geometry = getGridGeometry(original.width, original.height);
    const previewScale = Math.min(
      1,
      1200 / Math.max(original.width, original.height, 1)
    );
    const previewWidth = Math.max(
      1,
      Math.round(original.width * previewScale)
    );
    const previewHeight = Math.max(
      1,
      Math.round(original.height * previewScale)
    );
    if (
      mainCanvas.width !== previewWidth ||
      mainCanvas.height !== previewHeight
    ) {
      mainCanvas.width = previewWidth;
      mainCanvas.height = previewHeight;
    }
    const mainContext = mainCanvas.getContext('2d');
    if (!mainContext) return;

    composeRegion(mainContext, 0, 0, original.width, original.height);
    drawGridOverlay(
      mainContext,
      geometry,
      activeCellIndex
    );

    const activeCanvas = activeCanvasRef.current;
    const active = geometry.cells[activeCellIndex];
    if (!active || !activeCanvas) return;
    const activeScale = Math.min(
      1,
      520 / Math.max(active.sw, active.sh, 1)
    );
    const activeWidth = Math.max(1, Math.round(active.sw * activeScale));
    const activeHeight = Math.max(1, Math.round(active.sh * activeScale));
    if (
      activeCanvas.width !== activeWidth ||
      activeCanvas.height !== activeHeight
    ) {
      activeCanvas.width = activeWidth;
      activeCanvas.height = activeHeight;
    }
    const activeContext = activeCanvas.getContext('2d');
    if (!activeContext) return;
    composeRegion(
      activeContext,
      active.sx,
      active.sy,
      active.sw,
      active.sh
    );
  }, [activeCellIndex, composeRegion]);

  useEffect(() => {
    drawPreviews();
  }, [
    drawPreviews,
    imageMeta,
    transform,
    hasCharacter,
    cutoutStatus,
    activeCellIndex,
  ]);

  const scheduleTransform = useCallback(
    (next: CharacterTransform) => {
      transformRef.current = next;
      if (dragFrameRef.current !== null) return;
      dragFrameRef.current = requestAnimationFrame(() => {
        dragFrameRef.current = null;
        setTransform({ ...transformRef.current });
      });
    },
    []
  );

  const handlePointerDown = (
    event: React.PointerEvent<HTMLCanvasElement>
  ) => {
    if (!imageMeta || exporting) return;
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const ratioX = Math.min(
      1,
      Math.max(0, (event.clientX - rect.left) / rect.width)
    );
    const ratioY = Math.min(
      1,
      Math.max(0, (event.clientY - rect.top) / rect.height)
    );
    const col = Math.min(2, Math.floor(ratioX * 3));
    const row = Math.min(2, Math.floor(ratioY * 3));
    setActiveCellIndex(row * 3 + col);

    if (!characterCanvasRef.current) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startOffsetX: transformRef.current.offsetX,
      startOffsetY: transformRef.current.offsetY,
      displayWidth: rect.width,
      displayHeight: rect.height,
    };
    setDragging(true);
  };

  const handlePointerMove = (
    event: React.PointerEvent<HTMLCanvasElement>
  ) => {
    const drag = dragStateRef.current;
    const original = originalRef.current;
    if (
      !drag ||
      !original ||
      drag.pointerId !== event.pointerId ||
      exporting
    ) {
      return;
    }
    event.preventDefault();
    const deltaX =
      ((event.clientX - drag.startClientX) / drag.displayWidth) *
      original.width;
    const deltaY =
      ((event.clientY - drag.startClientY) / drag.displayHeight) *
      original.height;
    scheduleTransform({
      ...transformRef.current,
      // 对齐到原图像素网格：100% 缩放时九张拼合与单张导出可逐像素一致。
      offsetX: Math.round(drag.startOffsetX + deltaX),
      offsetY: Math.round(drag.startOffsetY + deltaY),
    });
  };

  const finishDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (mainCanvasRef.current?.hasPointerCapture(event.pointerId)) {
      mainCanvasRef.current.releasePointerCapture(event.pointerId);
    }
    dragStateRef.current = null;
    setDragging(false);
  };

  const handleScaleChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!hasCharacter || exporting) return;
    const nextScale = Number(event.target.value);
    const next = {
      ...transformRef.current,
      scale: Number.isFinite(nextScale) ? nextScale : 1,
    };
    transformRef.current = next;
    setTransform(next);
  };

  const resetCharacter = () => {
    if (exporting) return;
    transformRef.current = { ...EMPTY_TRANSFORM };
    setTransform({ ...EMPTY_TRANSFORM });
    setActiveCellIndex(4);
  };

  const skipCutout = () => {
    if (exporting) return;
    cutoutJobRef.current += 1;
    stopWorker();
    characterCanvasRef.current = null;
    setHasCharacter(false);
    setCutoutStatus('skipped');
    setCutoutProgress(0);
    setCutoutLabel('');
    setCutoutError('');
    setCutoutDevice(null);
  };

  const retryCutout = () => {
    const file = sourceFileRef.current;
    if (!file || exporting) return;
    const jobId = ++cutoutJobRef.current;
    void startCutout(file, jobId);
  };

  const handleStartOver = () => {
    if (exporting) return;
    uploadSequenceRef.current += 1;
    cutoutJobRef.current += 1;
    stopWorker();
    clearStoredResults();
    releaseImageBitmap(originalRef.current?.source);
    originalRef.current = null;
    sourceFileRef.current = null;
    characterCanvasRef.current = null;
    transformRef.current = { ...EMPTY_TRANSFORM };
    setTransform({ ...EMPTY_TRANSFORM });
    setImageMeta(null);
    setLoadingImage(false);
    setUploadError('');
    setHasCharacter(false);
    setCutoutStatus('idle');
    setCutoutProgress(0);
    setCutoutLabel('');
    setCutoutError('');
    setCutoutDevice(null);
    setActiveCellIndex(4);
    setDragging(false);
    setExportMode('single');
    setWantOriginalQuality(false);
    setWantZip(true);
    setExportError('');
    setAuthBlocked(null);
    dragStateRef.current = null;
  };

  const applyQuotaRemaining = (quotaRemaining: number) => {
    if (quotaRemaining < 0) return;
    setMemberInfo((previous) => {
      if (!previous) return previous;
      const safeRemaining = Math.max(0, quotaRemaining);
      return {
        ...previous,
        member: {
          ...previous.member,
          quotaRemaining: safeRemaining,
          usedToday: Math.max(
            0,
            previous.member.dailyQuota - safeRemaining
          ),
        },
      };
    });
  };

  const authorizeExport = async (
    data: Api.GadgetExport.AuthorizeRequest
  ): Promise<{
    data?: Api.GadgetExport.AuthorizeResponse | null;
    error?: unknown;
  }> => {
    if (!authed) {
      return {
        data: {
          allowed: true,
          token: 'guest-local-export',
          maxLongEdge: 0,
          watermark: GUEST_WATERMARK,
          allowZip: true,
          quotaRemaining: -1,
        },
      };
    }
    return authorizeGadgetExport(data);
  };

  const confirmExport = async (
    token: string
  ): Promise<{
    data?: Api.GadgetExport.ConfirmResponse | null;
    error?: unknown;
  }> => {
    if (!authed) {
      return {
        data: {
          confirmed: true,
          quotaRemaining: -1,
          exportedAt: new Date().toISOString(),
        },
      };
    }
    return confirmGadgetExport({ token });
  };

  const handleSaveCutout = async () => {
    const original = originalRef.current;
    const layer = characterCanvasRef.current;
    if (!original || !layer || !hasCharacter || exporting) return;

    setExporting(true);
    setExportKind('cutout');
    setExportError('');
    setAuthBlocked(null);
    setExportStage('申请授权…');
    clearStoredResults();

    try {
      const authorizeResponse = await authorizeExport({
        mode: 'cutout',
        targetWidth: layer.width,
        targetHeight: layer.height,
        gridCount: 9,
        wantOriginalQuality: false,
      });
      if (authorizeResponse.error || !authorizeResponse.data) {
        throw new Error(
          apiErrorMessage(
            authorizeResponse.error,
            '保存授权失败，请稍后重试。'
          )
        );
      }
      const authorization = authorizeResponse.data;
      applyQuotaRemaining(authorization.quotaRemaining);

      if (!authorization.allowed) {
        const message =
          authorization.message ||
          '当前账号无法保存透明 PNG，请检查配额或会员状态。';
        setAuthBlocked({
          message,
          upgradeRequired: Boolean(
            authorization.upgradeRequired
          ),
        });
        Toast.warning(message);
        return;
      }
      if (!authorization.token) {
        throw new Error('服务器未返回保存授权凭证，请重试。');
      }

      setExportStage('生成透明 PNG…');
      await nextFrame();
      const outputSize = calculateOutputSize(
        layer.width,
        layer.height,
        authorization.maxLongEdge
      );
      const keepOriginalPixels =
        outputSize.width === layer.width &&
        outputSize.height === layer.height &&
        outputSize.scale === 1 &&
        !authorization.watermark.enabled;

      let exportCanvas: HTMLCanvasElement;
      if (keepOriginalPixels) {
        // 原画质：直接编码抠图图层，不二次缩放、不叠加任何像素改动。
        exportCanvas = layer;
      } else {
        exportCanvas = document.createElement('canvas');
        exportCanvas.width = outputSize.width;
        exportCanvas.height = outputSize.height;
        const context = exportCanvas.getContext('2d');
        if (!context) {
          throw new Error('当前浏览器无法创建透明 PNG 画布。');
        }
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.clearRect(
          0,
          0,
          outputSize.width,
          outputSize.height
        );
        context.drawImage(
          layer,
          0,
          0,
          outputSize.width,
          outputSize.height
        );
        drawWatermark(context, authorization.watermark);
      }

      // PNG 不传 quality，浏览器按无损格式编码透明通道。
      const pngBlob = await canvasToBlob(
        exportCanvas,
        'image/png'
      );
      setExportStage('确认保存…');
      const confirmResponse = await confirmExport(
        authorization.token,
      );
      if (
        confirmResponse.error ||
        !confirmResponse.data?.confirmed
      ) {
        throw new Error(
          apiErrorMessage(
            confirmResponse.error,
            '保存确认失败，本次未扣减配额，请重试。'
          )
        );
      }
      applyQuotaRemaining(confirmResponse.data.quotaRemaining);

      const timestamp = formatTimestamp(new Date());
      const fileName = buildCutoutFilename(
        original.name,
        timestamp
      );
      const url = URL.createObjectURL(pngBlob);
      resultUrlsRef.current.push(url);
      const file: ExportedFile = {
        name: fileName,
        blob: pngBlob,
        url,
        bytes: pngBlob.size,
      };
      setExportResult({
        mode: 'cutout',
        files: [file],
        zipFile: null,
        width: outputSize.width,
        height: outputSize.height,
        watermarked: authorization.watermark.enabled,
        allowZip: false,
      });
      triggerDownload(file.url, file.name);
      Toast.success(
        keepOriginalPixels
          ? '透明人物 PNG 已按原画质保存'
          : '透明人物 PNG 已保存'
      );
    } catch (error) {
      const message = apiErrorMessage(
        error,
        '保存透明 PNG 失败，本次未扣减配额，请重试。'
      );
      setExportError(message);
      Toast.error(message);
    } finally {
      setExporting(false);
      setExportKind(null);
      setExportStage('');
    }
  };

  const handleExport = async () => {
    const original = originalRef.current;
    if (!original || exporting) return;

    const mode = exportMode;
    const geometry = getGridGeometry(original.width, original.height);
    setExporting(true);
    setExportKind('grid');
    setExportError('');
    setAuthBlocked(null);
    setExportStage('正在申请导出授权…');
    clearStoredResults();

    try {
      const authorizeResponse = await authorizeExport({
        mode,
        targetWidth: original.width,
        targetHeight: original.height,
        gridCount: 9,
        wantOriginalQuality,
      });
      if (authorizeResponse.error || !authorizeResponse.data) {
        throw new Error(
          apiErrorMessage(
            authorizeResponse.error,
            '导出授权失败，请稍后重试。'
          )
        );
      }
      const authorization = authorizeResponse.data;
      applyQuotaRemaining(authorization.quotaRemaining);

      if (!authorization.allowed) {
        setAuthBlocked({
          message:
            authorization.message ||
            '当前账号无法导出，请检查配额或会员状态。',
          upgradeRequired: Boolean(authorization.upgradeRequired),
        });
        return;
      }
      if (!authorization.token) {
        throw new Error('服务器未返回导出授权凭证，请重试。');
      }

      setExportStage('正在本地合成高清 PNG…');
      await nextFrame();

      const outputSize = calculateOutputSize(
        original.width,
        original.height,
        authorization.maxLongEdge
      );
      let pngBlobs: Blob[];
      const timestamp = formatTimestamp(new Date());
      let fileNames: string[] = [];

      if (mode === 'single') {
        const canvas = document.createElement('canvas');
        canvas.width = outputSize.width;
        canvas.height = outputSize.height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('当前浏览器无法创建导出画布。');
        composeRegion(
          context,
          0,
          0,
          original.width,
          original.height
        );
        drawWatermark(context, authorization.watermark);
        pngBlobs = [await canvasToBlob(canvas, 'image/png')];
        fileNames = [`cutout-grid-single-${timestamp}.png`];
      } else {
        const outputTiles = getOutputTiles(
          geometry,
          outputSize.width,
          outputSize.height
        );
        fileNames = geometry.cells.map(
          (cell) =>
            `cutout-grid-${timestamp}-${String(cell.index + 1).padStart(
              2,
              '0'
            )}.png`
        );
        pngBlobs = await Promise.all(
          geometry.cells.map(async (cell) => {
            const tile = outputTiles[cell.index];
            const tileCanvas = document.createElement('canvas');
            tileCanvas.width = tile.width;
            tileCanvas.height = tile.height;
            const tileContext = tileCanvas.getContext('2d');
            if (!tileContext) {
              throw new Error('当前浏览器无法创建九宫格导出画布。');
            }
            composeRegion(
              tileContext,
              cell.sx,
              cell.sy,
              cell.sw,
              cell.sh
            );
            drawWatermark(tileContext, authorization.watermark);
            return canvasToBlob(tileCanvas, 'image/png');
          })
        );
      }

      let zipBlob: Blob | null = null;
      const zipName = `cutout-grid-${timestamp}-nine.zip`;
      if (mode === 'nine' && authorization.allowZip && wantZip) {
        setExportStage('正在打包九宫格 ZIP…');
        await nextFrame();
        zipBlob = await createZipBlob(
          fileNames.map((name, index) => ({
            name,
            blob: pngBlobs[index],
          }))
        );
      }

      setExportStage('正在确认导出并扣减配额…');
      const confirmResponse = await confirmExport(
        authorization.token,
      );
      if (
        confirmResponse.error ||
        !confirmResponse.data?.confirmed
      ) {
        throw new Error(
          apiErrorMessage(
            confirmResponse.error,
            '导出确认失败，本次未扣减配额，请重试。'
          )
        );
      }
      applyQuotaRemaining(confirmResponse.data.quotaRemaining);

      const files: ExportedFile[] = pngBlobs.map((blob, index) => {
        const url = URL.createObjectURL(blob);
        resultUrlsRef.current.push(url);
        return {
          name: fileNames[index],
          blob,
          url,
          bytes: blob.size,
        };
      });
      let zipFile: ExportedFile | null = null;
      if (zipBlob) {
        const url = URL.createObjectURL(zipBlob);
        resultUrlsRef.current.push(url);
        zipFile = {
          name: zipName,
          blob: zipBlob,
          url,
          bytes: zipBlob.size,
        };
      }

      setExportResult({
        mode,
        files,
        zipFile,
        width: outputSize.width,
        height: outputSize.height,
        watermarked: authorization.watermark.enabled,
        allowZip: authorization.allowZip,
      });

      if (mode === 'single') {
        triggerDownload(files[0].url, files[0].name);
      } else if (zipFile) {
        triggerDownload(zipFile.url, zipFile.name);
      } else {
        triggerDownload(files[0].url, files[0].name);
      }
    } catch (error) {
      setExportError(
        apiErrorMessage(error, '导出失败，本次未扣减配额，请重试。')
      );
    } finally {
      setExporting(false);
      setExportKind(null);
      setExportStage('');
    }
  };

  const downloadSingleFile = (file: ExportedFile) => {
    triggerDownload(file.url, file.name);
  };

  const downloadAllNine = () => {
    if (!exportResult) return;
    exportResult.files.forEach((file, index) => {
      window.setTimeout(() => {
        triggerDownload(file.url, file.name);
      }, index * 220);
    });
  };

  const policyMaxLongEdge = memberInfo?.maxLongEdge ?? 0;
  const policyWatermark = memberInfo?.watermark;
  const policyAllowZip = Boolean(memberInfo?.allowZip);
  const member = memberInfo?.member;
  const freePolicy = memberInfo?.freePolicy;
  const memberPolicy = memberInfo?.memberPolicy;
  const originalQualityLocked = Boolean(
    memberInfo &&
      !member?.isPro &&
      freePolicy &&
      !policyAllowsOriginal(freePolicy)
  );

  return (
    <div className="gadgets-page cutout-page">
      <div className="gadgets-shell">
        <header className="gadgets-header cutout-header">
          <div className="gadgets-header__title">
            <div className="gadgets-header__icon">
              <IconImage />
            </div>
            <div>
              <h1>抠人九宫格</h1>
              <p>
                本地抠出人物透明图层，可直接保存透明人物 PNG，也可拖动人物导出单张或九张高清 PNG。
              </p>
            </div>
          </div>
          <span className="gadgets-badge">
            GPU 优先 · 本地处理 · 原图不上传
          </span>
        </header>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="cutout-hidden-input"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void handleImageFile(file);
          }}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/*"
          className="cutout-hidden-input"
          disabled={exporting}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void handleImageFile(file);
          }}
        />

        {!imageMeta ? (
          <div className="cutout-landing">
            <section className="gadgets-card cutout-upload-card">
              <button
                type="button"
                className={`cutout-dropzone ${
                  dropActive ? 'is-dragging' : ''
                }`}
                disabled={loadingImage}
                onClick={() => fileInputRef.current?.click()}
                onDragEnter={(event) => {
                  event.preventDefault();
                  setDropActive(true);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  setDropActive(true);
                }}
                onDragLeave={(event) => {
                  event.preventDefault();
                  setDropActive(false);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setDropActive(false);
                  const file = event.dataTransfer.files?.[0];
                  if (file) void handleImageFile(file);
                }}
              >
                <span className="cutout-upload-icon">
                  {loadingImage ? (
                    <span className="cutout-spinner" />
                  ) : (
                    <IconUpload size="extra-large" />
                  )}
                </span>
                <strong>
                  {loadingImage
                    ? '正在读取原图…'
                    : '点击上传照片，或拖拽图片到这里'}
                </strong>
                <span>
                  支持 JPG、PNG、WebP 等常见图片 · 单张不超过 60MB
                </span>
                <span className="cutout-dropzone__pill">
                  上传后自动在浏览器本地抠图
                </span>
              </button>
              {uploadError && (
                <div className="cutout-alert is-danger" role="alert">
                  {uploadError}
                </div>
              )}
            </section>

            <div className="cutout-benefits">
              <div className="gadgets-card cutout-benefit">
                <span className="cutout-benefit__index">01</span>
                <strong>照片不出浏览器</strong>
                <p>
                    优先使用 WebGPU 在本机加速抠图，不支持时自动回退 CPU；原图和人物图层不会上传。
                </p>
              </div>
              <div className="gadgets-card cutout-benefit">
                <span className="cutout-benefit__index">02</span>
                <strong>自由跨格拖动</strong>
                <p>
                  3×3 九宫格辅助线与裁切边界对齐，人物可以拖到任意位置并支持缩放。
                </p>
              </div>
              <div className="gadgets-card cutout-benefit">
                <span className="cutout-benefit__index">03</span>
                <strong>单张 / 九张一致导出</strong>
                <p>
                  单张完整图与九张独立图共用同一合成逻辑；导出前由服务器校验配额与配置。
                </p>
              </div>
            </div>

            <p className="cutout-privacy-note">
              <IconGridSquare />
              <span>
                首次抠图会从公开资源地址加载
                <code> isnet_fp16 </code>
                模型并在浏览器缓存；模型和 WASM
                只负责推理，不会接收或上传你的照片。支持 WebGPU 时优先使用 GPU。
              </span>
            </p>
          </div>
        ) : (
          <div className="cutout-workspace">
            <section className="gadgets-card cutout-editor-card">
              <div className="cutout-editor-toolbar">
                <div className="cutout-file-summary">
                  <span className="cutout-file-summary__thumb">
                    <IconImage />
                  </span>
                  <div>
                    <strong title={imageMeta.name}>{imageMeta.name}</strong>
                    <span>
                      {imageMeta.width} × {imageMeta.height} ·{' '}
                      {formatFileSize(imageMeta.bytes)}
                    </span>
                  </div>
                </div>
                <div className="cutout-toolbar-actions">
                  <Button
                    theme="borderless"
                    type="tertiary"
                    icon={<IconUpload />}
                    disabled={exporting}
                    onClick={() => replaceInputRef.current?.click()}
                  >
                    更换照片
                  </Button>
                  <Button
                    theme="borderless"
                    type="tertiary"
                    icon={<IconRefresh />}
                    disabled={exporting || !hasCharacter}
                    onClick={resetCharacter}
                  >
                    重置人物
                  </Button>
                </div>
              </div>

              {uploadError && (
                <div className="cutout-alert is-danger" role="alert">
                  {uploadError}
                </div>
              )}
              {imageMeta.warning && (
                <div className="cutout-alert is-warning">
                  {imageMeta.warning}
                </div>
              )}

              <div
                className={`cutout-status is-${cutoutStatus}`}
                aria-live="polite"
              >
                <div className="cutout-status__top">
                  <div className="cutout-status__text">
                    <span className="cutout-status__dot" />
                    <strong>{cutoutStatusTitle(cutoutStatus)}</strong>
                    {cutoutDevice && cutoutStatus !== 'idle' && (
                      <span
                        className={`cutout-device-chip is-${cutoutDevice}`}
                      >
                        {cutoutDevice === 'gpu'
                          ? 'WebGPU 加速'
                          : 'CPU 回退'}
                      </span>
                    )}
                    <span>
                      {cutoutStatus === 'running'
                        ? cutoutLabel || '正在本地抠图…'
                        : cutoutStatus === 'done'
                          ? cutoutDevice === 'gpu'
                            ? '人物透明图层已就绪（WebGPU 加速），可在画布上拖动人物。'
                            : cutoutDevice === 'cpu'
                              ? '人物透明图层已就绪（CPU 回退），可在画布上拖动人物。'
                              : '人物透明图层已就绪，可在画布上拖动人物。'
                          : cutoutStatus === 'error'
                            ? cutoutError ||
                              '抠图失败，可以重试或跳过抠图继续裁切。'
                            : cutoutStatus === 'skipped'
                              ? '已跳过抠图，导出时将仅按九宫格裁切原图。'
                              : '正在进行本地抠图…'}
                    </span>
                  </div>
                  <div className="cutout-status__actions">
                    {cutoutStatus === 'done' && hasCharacter && (
                      <Button
                        size="small"
                        theme="light"
                        type="primary"
                        icon={<IconDownload />}
                        loading={
                          exporting && exportKind === 'cutout'
                        }
                        disabled={
                          exporting && exportKind !== 'cutout'
                        }
                        onClick={() => void handleSaveCutout()}
                      >
                        {exporting && exportKind === 'cutout'
                          ? exportStage || '正在保存…'
                          : '保存透明 PNG'}
                      </Button>
                    )}
                    {cutoutStatus === 'running' && (
                      <Button
                        size="small"
                        theme="borderless"
                        type="tertiary"
                        onClick={skipCutout}
                      >
                        跳过抠图
                      </Button>
                    )}
                    {cutoutStatus === 'error' && (
                      <>
                        <Button
                          size="small"
                          theme="solid"
                          type="primary"
                          onClick={retryCutout}
                        >
                          重试抠图
                        </Button>
                        <Button
                          size="small"
                          theme="borderless"
                          type="tertiary"
                          onClick={skipCutout}
                        >
                          跳过抠图仅裁切
                        </Button>
                      </>
                    )}
                    {cutoutStatus === 'skipped' && (
                      <Button
                        size="small"
                        theme="borderless"
                        type="tertiary"
                        onClick={retryCutout}
                      >
                        重新抠图
                      </Button>
                    )}
                  </div>
                </div>
                {cutoutStatus === 'running' && (
                  <div
                    className="cutout-progress"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={cutoutProgress}
                  >
                    <span
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(4, cutoutProgress)
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="cutout-stage">
                <div
                  className={`cutout-canvas-box ${
                    isPortrait ? 'is-portrait' : ''
                  } ${hasCharacter ? 'has-character' : ''} ${
                    dragging ? 'is-dragging' : ''
                  }`}
                  style={{
                    aspectRatio: `${imageMeta.width} / ${imageMeta.height}`,
                  }}
                >
                  <canvas
                    ref={mainCanvasRef}
                    aria-label="九宫格编辑画布，点击选择格子并拖动人物"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishDrag}
                    onPointerCancel={finishDrag}
                  />
                  {activeCell && (
                    <span
                      className="cutout-cell-badge"
                      style={{
                        left: `${(activeCell.col / 3) * 100}%`,
                        top: `${(activeCell.row / 3) * 100}%`,
                      }}
                    >
                      第 {activeCellIndex + 1} 格
                    </span>
                  )}
                  <span className="cutout-drag-hint">
                    {hasCharacter
                      ? '按住拖动画布可移动人物'
                      : '点击任意格子可切换预览'}
                  </span>
                </div>
              </div>

              <div className="cutout-editor-controls">
                <div className="cutout-control-block">
                  <div className="cutout-control-head">
                    <strong>当前预览格</strong>
                    <span>
                      第 {Math.floor(activeCellIndex / 3) + 1} 行 · 第{' '}
                      {(activeCellIndex % 3) + 1} 列
                    </span>
                  </div>
                  <div
                    className="cutout-cell-picker"
                    role="group"
                    aria-label="选择当前预览格"
                  >
                    {gridGeometry?.cells.map((cell) => (
                      <button
                        key={cell.index}
                        type="button"
                        className={
                          activeCellIndex === cell.index
                            ? 'is-active'
                            : ''
                        }
                        aria-pressed={
                          activeCellIndex === cell.index
                        }
                        onClick={() =>
                          setActiveCellIndex(cell.index)
                        }
                      >
                        {cell.index + 1}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="cutout-control-block cutout-scale-control">
                  <div className="cutout-control-head">
                    <strong>人物缩放</strong>
                    <span>
                      {Math.round(transform.scale * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="2"
                    step="0.01"
                    value={transform.scale}
                    disabled={!hasCharacter || exporting}
                    aria-label="调整人物缩放比例"
                    onChange={handleScaleChange}
                  />
                  <div className="cutout-offset-readout">
                    <span>X {Math.round(transform.offsetX)}px</span>
                    <span>Y {Math.round(transform.offsetY)}px</span>
                  </div>
                </div>
              </div>

              <div className="cutout-storage-note">
                <span>
                  原图、人物透明图层与合成过程均在当前浏览器完成，不会提交到后端。
                </span>
                <Button
                  theme="borderless"
                  type="tertiary"
                  size="small"
                  disabled={exporting}
                  onClick={handleStartOver}
                >
                  清空并重新开始
                </Button>
              </div>
            </section>

            <aside className="cutout-side">
              <section className="gadgets-card cutout-preview-card">
                <div className="cutout-card-head">
                  <div>
                    <span className="cutout-eyebrow">当前格效果</span>
                    <h2>第 {activeCellIndex + 1} 格预览</h2>
                  </div>
                  <Tag color="green" size="small">
                    实时同步
                  </Tag>
                </div>
                <div
                  className="cutout-active-preview"
                  style={{
                    aspectRatio: activeCell
                      ? `${activeCell.sw} / ${activeCell.sh}`
                      : '1 / 1',
                  }}
                >
                  <canvas
                    ref={activeCanvasRef}
                    aria-label={`第 ${activeCellIndex + 1} 格导出效果预览`}
                  />
                </div>
                <p className="cutout-preview-tip">
                  预览与导出共用同一个
                  <code> composeRegion </code>
                  合成入口，裁切边界与画布辅助线一致。
                </p>
              </section>

              <section className="gadgets-card cutout-export-card">
                <div className="cutout-member-row">
                  <div className="cutout-member-identity">
                    <span className="cutout-member-icon">
                      {member?.isPro ? (
                        <IconCrownStroked />
                      ) : (
                        <IconGridSquare />
                      )}
                    </span>
                    <div>
                      <div className="cutout-member-name">
                        <strong>
                          {memberLoading
                            ? '正在读取账号配置…'
                            : member?.isPro
                              ? member.planName || '会员用户'
                              : member?.status === 'guest'
                                ? '游客模式'
                              : '免费用户'}
                        </strong>
                        {!memberLoading && (
                          <Tag
                            color={member?.isPro ? 'amber' : 'grey'}
                            size="small"
                          >
                            {member?.isPro
                              ? '会员'
                              : member?.status === 'guest'
                                ? '免登录'
                                : '免费版'}
                          </Tag>
                        )}
                      </div>
                      <span>
                        {member
                          ? member.status === 'guest'
                            ? '本地处理与导出不限次数'
                            : `今日剩余 ${member.quotaRemaining} / ${member.dailyQuota} 次`
                          : memberError
                            ? '将在导出时重新校验'
                            : '正在同步导出配额'}
                      </span>
                    </div>
                  </div>
                  {member?.status !== 'guest' && <Button
                    theme="borderless"
                    type="primary"
                    size="small"
                    onClick={() =>
                      navigate('/profile?tab=membership')
                    }
                  >
                    {member?.isPro ? '会员权益' : '了解会员'}
                    <IconArrowRight
                      style={{ marginLeft: 4 }}
                    />
                  </Button>}
                </div>

                {memberError && (
                  <div className="cutout-alert is-warning">
                    {memberError}
                  </div>
                )}

                <div className="cutout-policy-list">
                  <div className="cutout-policy-item">
                    <span>最大输出</span>
                    <strong>
                      {memberLoading
                        ? '读取中…'
                        : !memberInfo
                          ? '导出时由后端校验'
                          : policyMaxLongEdge > 0
                            ? `长边 ≤ ${policyMaxLongEdge}px`
                            : '原图最高画质'}
                    </strong>
                  </div>
                  <div className="cutout-policy-item">
                    <span>导出水印</span>
                    <strong>
                      {memberLoading
                        ? '读取中…'
                        : !memberInfo
                          ? '导出时由后端下发'
                          : policyWatermark?.enabled
                            ? `启用 · ${policyWatermark.text || '水印'}`
                            : '不添加水印'}
                    </strong>
                  </div>
                  <div className="cutout-policy-item">
                    <span>九宫格打包</span>
                    <strong>
                      {memberLoading
                        ? '读取中…'
                        : !memberInfo
                          ? '导出时由后端下发'
                          : policyAllowZip
                            ? '支持 ZIP 打包'
                            : !member?.isPro && memberPolicy?.allowZip
                              ? '会员专享 ZIP'
                              : '仅支持逐张下载'}
                    </strong>
                  </div>
                </div>

                {member && member.status !== 'guest' && freePolicy && memberPolicy && (
                  <div
                    className={`cutout-entitlement-note ${
                      member.isPro ? 'is-pro' : 'is-free'
                    }`}
                  >
                    <span>
                      {member.isPro ? '会员导出权益已生效' : '免费版导出权益'}
                    </span>
                    <strong>
                      {member.isPro
                        ? formatExportPolicy(memberPolicy)
                        : formatExportPolicy(freePolicy)}
                    </strong>
                    {!member.isPro && (
                      <small>
                        会员权益：{formatExportPolicy(memberPolicy)}
                      </small>
                    )}
                  </div>
                )}

                <div className="cutout-divider" />

                <div className="cutout-field">
                  <div className="cutout-control-head">
                    <strong>导出模式</strong>
                    <span>切换不会重置人物位置</span>
                  </div>
                  <div
                    className="cutout-mode-options"
                    role="group"
                    aria-label="选择导出模式"
                  >
                    <button
                      type="button"
                      className={
                        exportMode === 'single' ? 'is-active' : ''
                      }
                      aria-pressed={exportMode === 'single'}
                      disabled={exporting}
                      onClick={() => {
                        setExportMode('single');
                        setAuthBlocked(null);
                        setExportError('');
                      }}
                    >
                      <strong>单张完整图</strong>
                      <span>导出 1 张 PNG，九宫格仅作参考线</span>
                    </button>
                    <button
                      type="button"
                      className={
                        exportMode === 'nine' ? 'is-active' : ''
                      }
                      aria-pressed={exportMode === 'nine'}
                      disabled={exporting}
                      onClick={() => {
                        setExportMode('nine');
                        setAuthBlocked(null);
                        setExportError('');
                      }}
                    >
                      <strong>九张独立图</strong>
                      <span>按行优先编号，人物可跨格</span>
                    </button>
                  </div>
                </div>

                <div className="cutout-switch-list">
                  <div className="cutout-switch-row">
                    <div>
                      <strong>
                        申请原图画质
                        {originalQualityLocked && (
                          <Tag color="amber" size="small">
                            会员专享
                          </Tag>
                        )}
                      </strong>
                      <span>
                        {originalQualityLocked && memberPolicy
                          ? `会员专享 · 开通会员后可享：${formatExportPolicy(memberPolicy)}`
                          : member?.isPro && memberPolicy
                            ? `当前会员策略：${formatExportPolicy(memberPolicy)}`
                            : freePolicy && !member?.isPro
                              ? `当前免费版策略：${formatExportPolicy(freePolicy)}`
                              : '是否允许由后端授权决定，前端不会自行放宽'}
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={wantOriginalQuality}
                      aria-label="申请原图画质"
                      className={`cutout-switch ${
                        wantOriginalQuality ? 'is-on' : ''
                      }`}
                      disabled={exporting || originalQualityLocked}
                      onClick={() =>
                        setWantOriginalQuality((value) => !value)
                      }
                    >
                      <span />
                    </button>
                  </div>

                  {exportMode === 'nine' && (
                    <div className="cutout-switch-row">
                      <div>
                        <strong>
                          ZIP 打包下载
                          {!policyAllowZip &&
                            !member?.isPro &&
                            memberPolicy?.allowZip && (
                            <Tag color="amber" size="small">
                              会员专享
                            </Tag>
                          )}
                        </strong>
                        <span>
                          {!memberInfo && !memberLoading
                            ? '导出时由服务器授权决定是否允许打包'
                            : policyAllowZip
                              ? '把 9 张 PNG 打包成一个 ZIP（仍可逐张下载）'
                              : !member?.isPro && memberPolicy?.allowZip
                                ? '开通会员后可把 9 张 PNG 一键打包为 ZIP'
                              : '当前策略不支持打包，导出后可逐张保存'}
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={wantZip && policyAllowZip}
                        aria-label="ZIP 打包下载"
                        className={`cutout-switch ${
                          wantZip && policyAllowZip ? 'is-on' : ''
                        }`}
                        disabled={exporting || !policyAllowZip}
                        onClick={() => setWantZip((value) => !value)}
                      >
                        <span />
                      </button>
                    </div>
                  )}
                </div>

                {authBlocked && (
                  <div
                    className="cutout-alert is-warning cutout-auth-block"
                    role="alert"
                  >
                    <span>{authBlocked.message}</span>
                    {authBlocked.upgradeRequired && (
                      <Button
                        size="small"
                        theme="solid"
                        type="primary"
                        onClick={() =>
                          navigate('/profile?tab=membership')
                        }
                      >
                        查看会员权益
                      </Button>
                    )}
                  </div>
                )}
                {exportError && (
                  <div
                    className="cutout-alert is-danger"
                    role="alert"
                  >
                    {exportError}
                  </div>
                )}

                <Button
                  className="cutout-export-button"
                  theme="solid"
                  type="primary"
                  size="large"
                  block
                  icon={
                    exporting && exportKind === 'grid' ? undefined : (
                      <IconExport />
                    )
                  }
                  loading={exporting && exportKind === 'grid'}
                  disabled={!imageMeta || exporting}
                  onClick={() => void handleExport()}
                >
                  {exporting && exportKind === 'grid'
                    ? exportStage || '正在导出…'
                    : exportMode === 'single'
                      ? '授权并导出单张 PNG'
                      : policyAllowZip && wantZip
                        ? '授权并导出 9 张 + ZIP'
                        : '授权并导出 9 张 PNG'}
                </Button>
                <p className="cutout-export-hint">
                  点击后会先向后端提交模式、目标宽高和画质选项以校验会员与配额；请求体不包含任何图片数据。
                </p>

                {exportResult && (
                  <div className="cutout-results">
                    <div className="cutout-results__head">
                      <div>
                        <strong>
                          {exportResult.mode === 'cutout'
                            ? '透明人物 PNG 已保存'
                            : exportResult.mode === 'single'
                              ? '单张导出已完成'
                              : '九张独立图导出已完成'}
                        </strong>
                        <span>
                          {exportResult.mode === 'cutout'
                            ? '透明图尺寸'
                            : '整图尺寸'}{' '}
                          {exportResult.width} ×{' '}
                          {exportResult.height}px
                          {exportResult.watermarked
                            ? ' · 已按授权添加水印'
                            : ' · 无水印'}
                        </span>
                      </div>
                      <Tag color="green" size="small">
                        配额已确认
                      </Tag>
                    </div>

                    {exportResult.zipFile && (
                      <Button
                        theme="light"
                        type="primary"
                        icon={<IconDownload />}
                        block
                        onClick={() =>
                          downloadSingleFile(
                            exportResult.zipFile!
                          )
                        }
                      >
                        下载 ZIP（9 张 PNG）
                      </Button>
                    )}

                    {exportResult.mode === 'nine' && (
                      <Button
                        theme="borderless"
                        type="tertiary"
                        size="small"
                        block
                        onClick={downloadAllNine}
                      >
                        逐张下载全部 9 张
                      </Button>
                    )}

                    {exportResult.mode === 'nine' &&
                      !exportResult.zipFile && (
                        <p className="cutout-results__tip">
                          已自动开始下载第 1 张。其余图片请点击下方按钮逐张保存（浏览器可能拦截连续自动下载）。
                        </p>
                      )}

                    <div
                      className={`cutout-result-files ${
                        exportResult.mode === 'single' ||
                        exportResult.mode === 'cutout'
                          ? 'is-single'
                          : ''
                      }`}
                    >
                      {exportResult.files.map((file, index) => (
                        <button
                          key={file.name}
                          type="button"
                          onClick={() =>
                            downloadSingleFile(file)
                          }
                        >
                          <span>
                            {exportResult.mode === 'cutout'
                              ? '透明人物 PNG'
                              : exportResult.mode === 'single'
                                ? '完整图'
                                : `第 ${index + 1} 格`}
                            <small>
                              {formatFileSize(file.bytes)}
                            </small>
                          </span>
                          <IconDownload />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};

function drawGridOverlay(
  ctx: CanvasRenderingContext2D,
  geometry: GridGeometry,
  activeCellIndex: number
) {
  const canvas = ctx.canvas;
  const scaleX = canvas.width / geometry.width;
  const scaleY = canvas.height / geometry.height;
  const accent =
    getComputedStyle(canvas)
      .getPropertyValue('--semi-color-primary')
      .trim() || '#7c5cff';
  const dash = Math.max(
    5,
    Math.round(Math.min(canvas.width, canvas.height) / 110)
  );

  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([dash, Math.max(4, Math.round(dash * 0.72))]);
  ctx.beginPath();
  for (let index = 1; index <= 2; index += 1) {
    const x = geometry.xs[index] * scaleX;
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    const y = geometry.ys[index] * scaleY;
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
  }
  ctx.lineWidth = Math.max(3, canvas.width / 360);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.46)';
  ctx.stroke();
  ctx.lineWidth = Math.max(1.2, canvas.width / 900);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.stroke();

  const cell = geometry.cells[activeCellIndex];
  if (cell) {
    const x = cell.sx * scaleX;
    const y = cell.sy * scaleY;
    const width = cell.sw * scaleX;
    const height = cell.sh * scaleY;
    const inset = Math.max(3, Math.round(canvas.width / 240));
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.62)';
    ctx.lineWidth = Math.max(5, canvas.width / 190);
    ctx.strokeRect(
      x + inset,
      y + inset,
      Math.max(1, width - inset * 2),
      Math.max(1, height - inset * 2)
    );
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(2.5, canvas.width / 360);
    ctx.strokeRect(
      x + inset,
      y + inset,
      Math.max(1, width - inset * 2),
      Math.max(1, height - inset * 2)
    );
  }
  ctx.restore();
}

async function decodeImageFile(file: File): Promise<ImageSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      // Safari / 部分移动浏览器会对特定编码回退到 Image 解码。
    }
  }
  return loadImageFile(file);
}

function getImageWidth(source: ImageSource) {
  return source instanceof HTMLImageElement
    ? source.naturalWidth
    : source.width;
}

function getImageHeight(source: ImageSource) {
  return source instanceof HTMLImageElement
    ? source.naturalHeight
    : source.height;
}

function releaseImageBitmap(source: ImageSource | null | undefined) {
  if (
    source &&
    typeof ImageBitmap !== 'undefined' &&
    source instanceof ImageBitmap
  ) {
    source.close();
  }
}

function isImageFile(file: File) {
  return (
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name)
  );
}

function imageLoadErrorMessage(message: string) {
  if (/decode|image|图片|图像/i.test(message)) {
    return '浏览器无法解析这张图片，请转换为 JPG、PNG 或 WebP 后重试。';
  }
  return message || '图片读取失败，请重试。';
}

function cutoutStatusTitle(status: CutoutStatus) {
  switch (status) {
    case 'running':
      return '正在本地抠图';
    case 'done':
      return '人物抠图完成';
    case 'error':
      return '本地抠图失败';
    case 'skipped':
      return '已跳过抠图';
    default:
      return '准备抠图';
  }
}

function nextFrame() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
}

function formatTimestamp(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(
    date.getDate()
  )}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(
    date.getSeconds()
  )}`;
}

function buildCutoutFilename(originalName: string, timestamp: string) {
  const base = originalName
    .replace(/\.[^.]+$/, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim()
    .slice(0, 60);
  return `cutout-${base || 'character'}-${timestamp}.png`;
}

function triggerDownload(url: string, filename: string) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  // 部分移动浏览器在 click 返回后仍需要节点留在 DOM 中才能接管下载。
  window.setTimeout(() => anchor.remove(), 1000);
}

function apiErrorMessage(error: unknown, fallback: string) {
  if (!error) return fallback;
  const maybeError = error as {
    message?: string;
    response?: {
      data?: {
        msg?: string;
        message?: string;
      };
    };
  };
  return (
    maybeError.response?.data?.msg ||
    maybeError.response?.data?.message ||
    maybeError.message ||
    fallback
  );
}

async function createZipBlob(
  files: Array<{ name: string; blob: Blob }>
): Promise<Blob> {
  const entries: Record<string, Uint8Array> = {};
  await Promise.all(
    files.map(async (file) => {
      entries[file.name] = new Uint8Array(
        await file.blob.arrayBuffer()
      );
    })
  );
  return new Promise<Blob>((resolve, reject) => {
    zip(
      entries,
      { level: 0 },
      (error, data) => {
        if (error) {
          reject(new Error('九宫格 ZIP 打包失败，请重试。'));
          return;
        }
        resolve(
          new Blob([data], {
            type: 'application/zip',
          })
        );
      }
    );
  });
}

function policyAllowsOriginal(
  policy: Api.GadgetExport.ExportPolicyInfo
): boolean {
  return policy.maxLongEdge === 0 && !policy.watermark.enabled;
}

function formatExportPolicy(
  policy: Api.GadgetExport.ExportPolicyInfo
): string {
  const parts = [
    `每日 ${policy.dailyQuota} 次`,
    policy.maxLongEdge > 0
      ? `长边 ≤${policy.maxLongEdge}px`
      : '原图最高画质',
    policy.watermark.enabled ? '含水印' : '无水印',
    policy.allowZip ? '支持 ZIP' : '不支持 ZIP',
  ];
  return parts.join(' · ');
}

export default CutoutGridPage;
