import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Input, TextArea, Toast } from '@douyinfe/semi-ui';
import {
  IconClose,
  IconDesktop,
  IconExpand,
  IconFontColor,
  IconImage,
  IconRefresh,
  IconUpload,
  IconVideo,
} from '@douyinfe/semi-icons';
import { JwtHelper } from '@/utils/jwt';
import { getToken } from '@/utils/storage';
import {
  canvasToBlob,
  compressImageFile,
  downloadBlob,
  formatFileSize,
  loadImage,
} from '../imageTools';
import type { VideoCodec } from 'mediabunny';
import '../gadgets-common.scss';
import './big-screen-text.scss';

type FontId = 'sans' | 'round' | 'song' | 'kai' | 'fangsong' | 'bold' | 'mono';
type EffectId = 'plain' | 'shadow' | 'glow' | 'outline' | 'neon';
type BackgroundId =
  | 'birthday'
  | 'black-gold'
  | 'pink'
  | 'cream'
  | 'sunset'
  | 'ocean'
  | 'forest'
  | 'midnight'
  | 'rainbow'
  | 'white'
  | 'custom';
type DecorationId =
  | 'none'
  | 'confetti'
  | 'stars'
  | 'balloons'
  | 'sparkles'
  | 'hearts';
type TextAlign = 'left' | 'center' | 'right';
type Orientation = 'portrait' | 'landscape';
type ExportResolution = '1080p' | '4k';

interface BigTextSettings {
  text: string;
  subtext: string;
  fontId: FontId;
  fontSize: number;
  letterSpacing: number;
  textColor: string;
  gradientEnabled: boolean;
  gradientEndColor: string;
  effect: EffectId;
  align: TextAlign;
  backgroundId: BackgroundId;
  backgroundDim: number;
  decoration: DecorationId;
  orientation: Orientation;
  customBackground: string;
  marqueeEnabled: boolean;
  marqueeDuration: number;
  exportResolution: ExportResolution;
}

interface FontPreset {
  id: FontId;
  name: string;
  family: string;
  weight: number;
}

interface BackgroundPreset {
  id: BackgroundId;
  name: string;
  background: string;
  light: boolean;
  defaultText: string;
  defaultDim: number;
  preview: string;
}

interface BigTextTemplate {
  id: string;
  name: string;
  emoji: string;
  settings: Partial<BigTextSettings>;
}

const STORAGE_PREFIX = 'fishdream:gadget:big-screen-text:v1:';

const FONTS: FontPreset[] = [
  {
    id: 'sans',
    name: '现代黑体',
    family:
      '"PingFang SC", "HarmonyOS Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif',
    weight: 800,
  },
  {
    id: 'round',
    name: '圆润可爱',
    family:
      '"Yuanti SC", "YouYuan", "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif',
    weight: 700,
  },
  {
    id: 'song',
    name: '文艺宋体',
    family: '"Songti SC", "STSong", "Noto Serif CJK SC", "SimSun", serif',
    weight: 700,
  },
  {
    id: 'kai',
    name: '手写楷体',
    family:
      '"Kaiti SC", "STKaiti", "KaiTi", "DFKai-SB", "Noto Serif CJK SC", serif',
    weight: 700,
  },
  {
    id: 'fangsong',
    name: '复古仿宋',
    family:
      '"FangSong", "STFangsong", "FangSong_GB2312", "Noto Serif CJK SC", serif',
    weight: 600,
  },
  {
    id: 'bold',
    name: '力量粗黑',
    family:
      '"Impact", "Arial Black", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif',
    weight: 900,
  },
  {
    id: 'mono',
    name: '等宽科技',
    family:
      '"SFMono-Regular", "Cascadia Mono", "Roboto Mono", Consolas, monospace',
    weight: 700,
  },
];

const BACKGROUNDS: BackgroundPreset[] = [
  {
    id: 'birthday',
    name: '生日派对',
    background:
      'radial-gradient(circle at 16% 16%, rgba(255, 107, 154, 0.85) 0, transparent 30%), radial-gradient(circle at 86% 18%, rgba(255, 209, 102, 0.72) 0, transparent 28%), radial-gradient(circle at 78% 88%, rgba(108, 140, 255, 0.78) 0, transparent 34%), linear-gradient(150deg, #231942 0%, #3b1d4f 46%, #13213e 100%)',
    light: false,
    defaultText: '#fff8e7',
    defaultDim: 16,
    preview:
      'radial-gradient(circle at 20% 20%, #ff6b9a, transparent 32%), radial-gradient(circle at 82% 30%, #ffd166, transparent 30%), linear-gradient(145deg, #231942, #13213e)',
  },
  {
    id: 'black-gold',
    name: '黑金高级',
    background:
      'radial-gradient(circle at 50% 18%, rgba(196, 148, 65, 0.28) 0, transparent 44%), linear-gradient(155deg, #080808 0%, #17120b 52%, #241b0d 100%)',
    light: false,
    defaultText: '#f8d986',
    defaultDim: 10,
    preview: 'radial-gradient(circle at 50% 20%, #6b4c22, transparent 46%), linear-gradient(145deg, #0a0a0a, #21190d)',
  },
  {
    id: 'pink',
    name: '甜心粉',
    background:
      'radial-gradient(circle at 22% 18%, rgba(255, 214, 232, 0.85) 0, transparent 34%), linear-gradient(150deg, #ff8fb5 0%, #e45b95 50%, #8e2b67 100%)',
    light: false,
    defaultText: '#fff6fb',
    defaultDim: 8,
    preview: 'radial-gradient(circle at 24% 22%, #ffd6e8, transparent 34%), linear-gradient(145deg, #ff8fb5, #8e2b67)',
  },
  {
    id: 'cream',
    name: '奶油温柔',
    background:
      'radial-gradient(circle at 80% 15%, rgba(255, 255, 255, 0.9) 0, transparent 32%), linear-gradient(155deg, #fffaf0 0%, #f5e3c8 55%, #e5c59d 100%)',
    light: true,
    defaultText: '#5b3020',
    defaultDim: 0,
    preview: 'linear-gradient(145deg, #fffaf0, #e5c59d)',
  },
  {
    id: 'sunset',
    name: '日落暖橙',
    background:
      'radial-gradient(circle at 78% 20%, rgba(255, 224, 145, 0.9) 0, transparent 30%), linear-gradient(155deg, #ffb26b 0%, #ee6c68 50%, #50365f 100%)',
    light: false,
    defaultText: '#fff9ed',
    defaultDim: 8,
    preview: 'radial-gradient(circle at 75% 22%, #ffe091, transparent 30%), linear-gradient(145deg, #ffb26b, #ee6c68 52%, #50365f)',
  },
  {
    id: 'ocean',
    name: '深海蓝',
    background:
      'radial-gradient(circle at 18% 18%, rgba(102, 224, 255, 0.45) 0, transparent 34%), linear-gradient(155deg, #0d3044 0%, #17526b 48%, #102237 100%)',
    light: false,
    defaultText: '#f1fbff',
    defaultDim: 10,
    preview: 'radial-gradient(circle at 20% 20%, #66e0ff, transparent 34%), linear-gradient(145deg, #0d3044, #102237)',
  },
  {
    id: 'forest',
    name: '森林绿',
    background:
      'radial-gradient(circle at 80% 18%, rgba(191, 244, 177, 0.45) 0, transparent 34%), linear-gradient(155deg, #123f35 0%, #1e5a43 50%, #0c2926 100%)',
    light: false,
    defaultText: '#f1fff2',
    defaultDim: 8,
    preview: 'radial-gradient(circle at 78% 18%, #bff4b1, transparent 34%), linear-gradient(145deg, #123f35, #0c2926)',
  },
  {
    id: 'midnight',
    name: '星空夜',
    background:
      'radial-gradient(circle at 50% 22%, rgba(112, 95, 255, 0.46) 0, transparent 36%), linear-gradient(155deg, #050716 0%, #101c42 54%, #25194b 100%)',
    light: false,
    defaultText: '#f5f3ff',
    defaultDim: 8,
    preview: 'radial-gradient(circle at 50% 22%, #705fff, transparent 36%), linear-gradient(145deg, #050716, #25194b)',
  },
  {
    id: 'rainbow',
    name: '缤纷彩虹',
    background:
      'radial-gradient(circle at 16% 84%, rgba(255, 108, 148, 0.82) 0, transparent 34%), radial-gradient(circle at 86% 16%, rgba(255, 218, 120, 0.82) 0, transparent 32%), linear-gradient(135deg, #4c6fff 0%, #8a5cf6 42%, #f15a8c 72%, #ff8a5c 100%)',
    light: false,
    defaultText: '#ffffff',
    defaultDim: 10,
    preview: 'linear-gradient(135deg, #4c6fff, #8a5cf6 42%, #f15a8c 72%, #ff8a5c)',
  },
  {
    id: 'white',
    name: '极简白',
    background:
      'radial-gradient(circle at 50% 0, rgba(255, 255, 255, 0.98), transparent 55%), linear-gradient(160deg, #ffffff 0%, #f5f4f0 100%)',
    light: true,
    defaultText: '#1f2937',
    defaultDim: 0,
    preview: 'linear-gradient(145deg, #ffffff, #f1f0ec)',
  },
  {
    id: 'custom',
    name: '自定义图片',
    background: 'linear-gradient(155deg, #111827, #1f2937)',
    light: false,
    defaultText: '#ffffff',
    defaultDim: 18,
    preview: 'linear-gradient(145deg, #1f2937, #475569)',
  },
];

const TEMPLATES: BigTextTemplate[] = [
  {
    id: 'birthday',
    name: '今天我过生日',
    emoji: '🎂',
    settings: {
      text: '今天我过生日',
      subtext: '愿所有美好如约而至',
      fontId: 'round',
      fontSize: 12,
      letterSpacing: 3,
      textColor: '#fff8e7',
      gradientEnabled: false,
      gradientEndColor: '#ffd166',
      effect: 'glow',
      align: 'center',
      backgroundId: 'birthday',
      backgroundDim: 16,
      decoration: 'confetti',
      orientation: 'portrait',
    },
  },
  {
    id: 'newyear',
    name: '新年快乐',
    emoji: '🎆',
    settings: {
      text: '新年快乐',
      subtext: '岁岁常欢愉 · 年年皆胜意',
      fontId: 'song',
      fontSize: 17,
      letterSpacing: 6,
      textColor: '#f8d986',
      gradientEnabled: true,
      gradientEndColor: '#fff3c4',
      effect: 'shadow',
      align: 'center',
      backgroundId: 'black-gold',
      backgroundDim: 10,
      decoration: 'stars',
      orientation: 'portrait',
    },
  },
  {
    id: 'graduation',
    name: '毕业快乐',
    emoji: '🎓',
    settings: {
      text: '毕业快乐',
      subtext: '下一站，继续闪闪发光',
      fontId: 'kai',
      fontSize: 16,
      letterSpacing: 5,
      textColor: '#fff7e8',
      gradientEnabled: false,
      gradientEndColor: '#ffd166',
      effect: 'shadow',
      align: 'center',
      backgroundId: 'sunset',
      backgroundDim: 8,
      decoration: 'sparkles',
      orientation: 'portrait',
    },
  },
  {
    id: 'love',
    name: '我爱你',
    emoji: '💗',
    settings: {
      text: '我爱你',
      subtext: '今天比昨天更爱你',
      fontId: 'song',
      fontSize: 20,
      letterSpacing: 5,
      textColor: '#fff5fa',
      gradientEnabled: false,
      gradientEndColor: '#ffd0e4',
      effect: 'glow',
      align: 'center',
      backgroundId: 'pink',
      backgroundDim: 8,
      decoration: 'hearts',
      orientation: 'portrait',
    },
  },
  {
    id: 'weekend',
    name: '周末愉快',
    emoji: '🌿',
    settings: {
      text: '周末愉快',
      subtext: '把时间还给自己',
      fontId: 'round',
      fontSize: 16,
      letterSpacing: 6,
      textColor: '#f1fff2',
      gradientEnabled: false,
      gradientEndColor: '#c8f7c5',
      effect: 'plain',
      align: 'center',
      backgroundId: 'forest',
      backgroundDim: 8,
      decoration: 'sparkles',
      orientation: 'portrait',
    },
  },
  {
    id: 'travel',
    name: '出发去旅行',
    emoji: '✈️',
    settings: {
      text: '出发去旅行',
      subtext: '去看山，也去看海',
      fontId: 'bold',
      fontSize: 14,
      letterSpacing: 5,
      textColor: '#ffffff',
      gradientEnabled: false,
      gradientEndColor: '#a5f3fc',
      effect: 'shadow',
      align: 'center',
      backgroundId: 'ocean',
      backgroundDim: 8,
      decoration: 'none',
      orientation: 'portrait',
    },
  },
];

const TEXT_COLORS = [
  '#ffffff',
  '#fff8e7',
  '#f8d986',
  '#ffc7dd',
  '#ff7b7b',
  '#7dd3fc',
  '#86efac',
  '#c4b5fd',
  '#111827',
];

const GRADIENT_PAIRS = [
  ['#fff7ae', '#ff8a5b'],
  ['#a7f3d0', '#22d3ee'],
  ['#fbcfe8', '#c084fc'],
  ['#fde68a', '#f59e0b'],
];

const EFFECTS: Array<[EffectId, string]> = [
  ['plain', '简约'],
  ['shadow', '阴影'],
  ['glow', '柔光'],
  ['neon', '霓虹'],
  ['outline', '描边'],
];

const DECORATIONS: Array<[DecorationId, string, string]> = [
  ['none', '无', '·'],
  ['confetti', '彩纸', '🎊'],
  ['stars', '星星', '✦'],
  ['balloons', '气球', '🎈'],
  ['sparkles', '闪光', '✧'],
  ['hearts', '爱心', '♥'],
];

const DEFAULT_SETTINGS: BigTextSettings = {
  text: '今天我过生日',
  subtext: '愿所有美好如约而至',
  fontId: 'round',
  fontSize: 12,
  letterSpacing: 3,
  textColor: '#fff8e7',
  gradientEnabled: false,
  gradientEndColor: '#ffd166',
  effect: 'glow',
  align: 'center',
  backgroundId: 'birthday',
  backgroundDim: 16,
  decoration: 'confetti',
  orientation: 'portrait',
  customBackground: '',
  marqueeEnabled: false,
  marqueeDuration: 14,
  exportResolution: '4k',
};

const CONFETTI_COLORS = [
  '#ff7aa2',
  '#ffd166',
  '#67e8f9',
  '#a78bfa',
  '#86efac',
  '#fb923c',
];

const PARTICLES = Array.from({ length: 30 }, (_, index) => ({
  left: seeded(index, 1) * 100,
  top: seeded(index, 2) * 100,
  rotate: seeded(index, 3) * 360,
  scale: 0.65 + seeded(index, 4) * 0.9,
  opacity: 0.34 + seeded(index, 5) * 0.5,
}));

const BALLOONS = [
  { left: 8, top: 14, color: '#ff8fb5', scale: 1 },
  { left: 84, top: 10, color: '#ffd166', scale: 0.82 },
  { left: 14, top: 68, color: '#8b5cf6', scale: 0.78 },
  { left: 82, top: 64, color: '#67e8f9', scale: 1.08 },
  { left: 68, top: 4, color: '#86efac', scale: 0.66 },
  { left: 26, top: 6, color: '#fb923c', scale: 0.7 },
];

const BigScreenTextPage: React.FC = () => {
  const [settings, setSettings] = useState<BigTextSettings>(loadSettings);
  const [activeTemplateId, setActiveTemplateId] = useState('birthday');
  const [uploadingBackground, setUploadingBackground] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [viewport, setViewport] = useState(readViewportSize);
  const [imageExporting, setImageExporting] = useState(false);
  const [videoExporting, setVideoExporting] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const nativeFullscreenRef = useRef(false);
  const cancelVideoRef = useRef(false);

  useEffect(
    () => () => {
      cancelVideoRef.current = true;
    },
    []
  );

  useEffect(() => {
    const timer = window.setTimeout(() => saveSettings(settings), 220);
    return () => window.clearTimeout(timer);
  }, [settings]);

  useEffect(() => {
    const updateViewport = () => setViewport(readViewportSize());
    const scheduleUpdate = () => {
      updateViewport();
      window.setTimeout(updateViewport, 120);
      window.setTimeout(updateViewport, 360);
    };
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('orientationchange', scheduleUpdate);
    window.visualViewport?.addEventListener('resize', scheduleUpdate);
    window.visualViewport?.addEventListener('scroll', updateViewport);
    screen.orientation?.addEventListener?.('change', scheduleUpdate);
    return () => {
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('orientationchange', scheduleUpdate);
      window.visualViewport?.removeEventListener('resize', scheduleUpdate);
      window.visualViewport?.removeEventListener('scroll', updateViewport);
      screen.orientation?.removeEventListener?.('change', scheduleUpdate);
    };
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const fullscreenElement =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element })
          .webkitFullscreenElement;
      if (fullscreenElement) {
        nativeFullscreenRef.current = true;
        return;
      }
      if (nativeFullscreenRef.current) {
        nativeFullscreenRef.current = false;
        const touchDevice =
          (typeof window.matchMedia === 'function' &&
            window.matchMedia('(pointer: coarse)').matches) ||
          navigator.maxTouchPoints > 0;
        // 手机横竖屏切换时部分浏览器会短暂退出原生全屏，保留展示图层，
        // 避免顶部导航重新出现；桌面端按 Esc 退出原生全屏则同步关闭图层。
        if (!touchDevice) setPresenting(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener(
      'webkitfullscreenchange',
      handleFullscreenChange as EventListener
    );
    return () =>
      {
        document.removeEventListener('fullscreenchange', handleFullscreenChange);
        document.removeEventListener(
          'webkitfullscreenchange',
          handleFullscreenChange as EventListener
        );
      };
  }, []);

  useEffect(() => {
    if (!presenting) return;
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.classList.add('bst-presenting');
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') exitPresentation();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.classList.remove('bst-presenting');
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
    // exitPresentation only toggles local presentation state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presenting]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(
      () => setControlsVisible(false),
      2600
    );
  }, []);

  useEffect(() => {
    if (!presenting) {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      return;
    }
    revealControls();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [presenting, revealControls]);

  const updateSetting = <K extends keyof BigTextSettings>(
    key: K,
    value: BigTextSettings[K]
  ) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const applyTemplate = (template: BigTextTemplate) => {
    setActiveTemplateId(template.id);
    setSettings((current) => ({
      ...current,
      ...template.settings,
    }));
  };

  const selectBackground = (id: BackgroundPreset['id']) => {
    setSettings((current) => ({
      ...current,
      backgroundId: id,
      backgroundDim: BACKGROUNDS.find((item) => item.id === id)?.defaultDim ?? 0,
      textColor:
        id === 'custom'
          ? current.textColor
          : BACKGROUNDS.find((item) => item.id === id)?.defaultText ??
            current.textColor,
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
        maxDimension: 1920,
        mime: 'image/jpeg',
        maxBytes: Math.round(1.8 * 1024 * 1024),
        backgroundFill: '#0f172a',
      });
      setSettings((current) => ({
        ...current,
        customBackground: result.dataUrl,
        backgroundId: 'custom',
        backgroundDim: 18,
        textColor:
          current.backgroundId === 'cream' || current.backgroundId === 'white'
            ? '#ffffff'
            : current.textColor,
      }));
      Toast.success(`背景图已压缩 · ${formatFileSize(result.bytes)}`);
    } catch (error) {
      Toast.error(errorMessage(error));
    } finally {
      setUploadingBackground(false);
    }
  };

  const enterPresentation = async () => {
    setPresenting(true);
    setControlsVisible(true);
    try {
      const root = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      const fullscreenElement =
        document.fullscreenElement ||
        (document as Document & { webkitFullscreenElement?: Element })
          .webkitFullscreenElement;
      if (!fullscreenElement) {
        if (typeof root.requestFullscreen === 'function') {
          await root.requestFullscreen();
          nativeFullscreenRef.current = true;
        } else if (typeof root.webkitRequestFullscreen === 'function') {
          await root.webkitRequestFullscreen();
          nativeFullscreenRef.current = true;
        }
      }
    } catch {
      nativeFullscreenRef.current = false;
    }
  };

  const exitPresentation = async () => {
    nativeFullscreenRef.current = false;
    setPresenting(false);
    const extendedDocument = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else if (
        extendedDocument.webkitFullscreenElement &&
        extendedDocument.webkitExitFullscreen
      ) {
        await extendedDocument.webkitExitFullscreen();
      }
    } catch {
      // 已经退出全屏时忽略。
    }
  };

  const handleExportImage = async () => {
    if (imageExporting || videoExporting) return;
    setImageExporting(true);
    try {
      const { width, height } = getExportDimensions(
        settings.orientation,
        settings.exportResolution
      );
      const backgroundImage =
        settings.backgroundId === 'custom' && settings.customBackground
          ? await loadImage(settings.customBackground)
          : null;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('当前浏览器无法创建图片画布');
      renderBigTextFrame(context, settings, width, height, {
        backgroundImage,
        forceStatic: true,
      });
      const blob = await canvasToBlob(canvas, 'image/png');
      downloadBlob(blob, `bigtext-${Date.now()}-${width}x${height}.png`);
      Toast.success(
        `高清图片已导出 · ${width}×${height} PNG${
          settings.exportResolution === '4k' ? ' 4K' : ''
        }`
      );
    } catch (error) {
      Toast.error(errorMessage(error));
    } finally {
      setImageExporting(false);
    }
  };

  const handleExportVideo = async () => {
    if (videoExporting) {
      cancelVideoRef.current = true;
      return;
    }
    if (!settings.marqueeEnabled) {
      Toast.warning('请先开启循环滚动，再导出动画视频');
      return;
    }
    if (imageExporting) return;

    setVideoExporting(true);
    setVideoProgress(0);
    cancelVideoRef.current = false;
    let activeOutput: { cancel: () => Promise<void> } | null = null;
    try {
      const {
        Output,
        Mp4OutputFormat,
        BufferTarget,
        CanvasSource,
        Quality,
        getFirstEncodableVideoCodec,
      } = await import('mediabunny');

      let dimensions = getExportDimensions(
        settings.orientation,
        settings.exportResolution
      );
      let bitrate =
        settings.exportResolution === '4k' ? 32_000_000 : 16_000_000;
      let quality = new Quality({ bitrate, bitrateMode: 'variable' });
      const codecOrder: VideoCodec[] = ['avc', 'hevc', 'vp9', 'av1'];
      let codec = await getFirstEncodableVideoCodec(codecOrder, {
        width: dimensions.width,
        height: dimensions.height,
        quality,
        frameRate: 60,
      });
      let fellBackTo1080p = false;

      if (!codec && settings.exportResolution === '4k') {
        dimensions = getExportDimensions(settings.orientation, '1080p');
        bitrate = 16_000_000;
        quality = new Quality({ bitrate, bitrateMode: 'variable' });
        codec = await getFirstEncodableVideoCodec(codecOrder, {
          width: dimensions.width,
          height: dimensions.height,
          quality,
          frameRate: 60,
        });
        fellBackTo1080p = Boolean(codec);
      }
      if (!codec) {
        throw new Error(
          '当前浏览器不支持 MP4 60FPS 编码，请使用最新版 Chrome、Edge 或安卓浏览器'
        );
      }
      if (fellBackTo1080p) {
        Toast.info('当前设备不支持 4K 60FPS，已自动切换为 1080P 60FPS');
      }

      const { width, height } = dimensions;
      const backgroundImage =
        settings.backgroundId === 'custom' && settings.customBackground
          ? await loadImage(settings.customBackground)
          : null;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('当前浏览器无法创建视频画布');

      const baseCanvas = document.createElement('canvas');
      baseCanvas.width = width;
      baseCanvas.height = height;
      const baseContext = baseCanvas.getContext('2d');
      if (!baseContext) throw new Error('当前浏览器无法创建视频画布');
      renderBigTextBase(
        baseContext,
        settings,
        width,
        height,
        backgroundImage
      );

      const target = new BufferTarget();
      const output = new Output({
        format: new Mp4OutputFormat(),
        target,
      });
      activeOutput = output;
      const videoSource = new CanvasSource(canvas, {
        codec,
        quality,
        keyFrameInterval: 2,
        latencyMode: 'quality',
      });
      output.addVideoTrack(videoSource, { frameRate: 60, bitrate });
      await output.start();

      const fps = 60;
      const totalFrames = Math.max(6, settings.marqueeDuration) * fps;
      let encodedFrames = 0;
      for (let frame = 0; frame < totalFrames; frame += 1) {
        if (cancelVideoRef.current) break;
        renderBigTextFrame(context, settings, width, height, {
          backgroundImage,
          baseCanvas,
          marqueeProgress: frame / totalFrames,
          forceStatic: false,
        });
        await videoSource.add(frame / fps, 1 / fps);
        encodedFrames = frame + 1;
        if (frame % 6 === 0 || frame === totalFrames - 1) {
          const percent = Math.min(
            99,
            Math.round((encodedFrames / totalFrames) * 100)
          );
          setVideoProgress(percent);
          await new Promise<void>((resolve) =>
            window.setTimeout(resolve, 0)
          );
        }
      }
      if (!encodedFrames) {
        videoSource.close();
        await output.cancel();
        activeOutput = null;
        Toast.info('已取消视频导出');
        return;
      }
      videoSource.close();
      await output.finalize();
      activeOutput = null;

      const buffer = target.buffer;
      if (!buffer || buffer.byteLength === 0) {
        throw new Error('MP4 文件生成失败，请重试');
      }
      const blob = new Blob([buffer], { type: 'video/mp4' });
      downloadBlob(
        blob,
        `bigtext-${Date.now()}-${width}x${height}-60fps.mp4`
      );
      Toast.success(
        `MP4 循环视频已导出 · ${
          width >= 2160 ? '4K' : '1080P'
        } · 60FPS`
      );
    } catch (error) {
      if (activeOutput) {
        await activeOutput.cancel().catch(() => undefined);
      }
      Toast.error(errorMessage(error));
    } finally {
      setVideoExporting(false);
      setVideoProgress(0);
      cancelVideoRef.current = false;
    }
  };

  const activeTemplate =
    TEMPLATES.find((item) => item.id === activeTemplateId) ?? TEMPLATES[0];

  return (
    <div className="gadgets-page bst-page">
      <div className="gadgets-shell">
        <header className="gadgets-header">
          <div className="gadgets-header__title">
            <div className="gadgets-header__icon">
              <IconFontColor />
            </div>
            <div>
              <h1>大屏文字</h1>
              <p>多字体、多颜色、多样式、多背景，全屏后直接用手机屏幕拍照。</p>
            </div>
          </div>
          <span className="gadgets-badge">支持手机全屏展示</span>
        </header>

        <div className="bst-workspace">
          <aside className="gadgets-card gadgets-panel bst-controls">
            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>快速模板</strong>
                <span>点击立即套用，可继续微调</span>
              </div>
              <div className="bst-template-strip">
                {TEMPLATES.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    className={
                      activeTemplateId === template.id ? 'is-active' : ''
                    }
                    onClick={() => applyTemplate(template)}
                  >
                    <span>{template.emoji}</span>
                    <small>{template.name}</small>
                  </button>
                ))}
              </div>
            </section>

            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>文字内容</strong>
                <span>{Array.from(settings.text).length} 字</span>
              </div>
              <div className="bst-field">
                <span className="gadgets-label">主文字</span>
                <TextArea
                  value={settings.text}
                  onChange={(value) => updateSetting('text', value)}
                  maxCount={80}
                  autosize={{ minRows: 2, maxRows: 4 }}
                  placeholder="输入要放大展示的文字"
                />
              </div>
              <div className="bst-field">
                <span className="gadgets-label">副文字（可选）</span>
                <Input
                  value={settings.subtext}
                  onChange={(value) => updateSetting('subtext', value)}
                  maxLength={100}
                  placeholder="例如：愿所有美好如约而至"
                />
              </div>
            </section>

            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>字体</strong>
                <span>自动适配手机常见中文字体</span>
              </div>
              <div className="bst-font-grid">
                {FONTS.map((font) => (
                  <button
                    key={font.id}
                    type="button"
                    className={settings.fontId === font.id ? 'is-active' : ''}
                    onClick={() => updateSetting('fontId', font.id)}
                  >
                    <b style={{ fontFamily: font.family, fontWeight: font.weight }}>
                      字
                    </b>
                    <small>{font.name}</small>
                  </button>
                ))}
              </div>
            </section>

            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>颜色与效果</strong>
                <span>可自定义纯色、渐变与文字质感</span>
              </div>
              <div className="bst-color-row">
                {TEXT_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    className={`gadgets-color-dot bst-text-color-dot ${
                      settings.textColor === color ? 'is-active' : ''
                    }`}
                    style={{ background: color }}
                    title={color}
                    onClick={() => updateSetting('textColor', color)}
                  />
                ))}
                <label className="bst-custom-color">
                  <input
                    type="color"
                    value={settings.textColor}
                    onChange={(event) =>
                      updateSetting('textColor', event.target.value)
                    }
                    aria-label="自定义文字颜色"
                  />
                  <span>自定义</span>
                </label>
              </div>

              <button
                type="button"
                className={`bst-toggle-row ${
                  settings.gradientEnabled ? 'is-active' : ''
                }`}
                onClick={() =>
                  updateSetting('gradientEnabled', !settings.gradientEnabled)
                }
              >
                <span>
                  <strong>渐变文字</strong>
                  <small>主文字使用双色渐变填充</small>
                </span>
                <i aria-hidden="true" />
              </button>

              {settings.gradientEnabled ? (
                <div className="bst-gradient-row">
                  {GRADIENT_PAIRS.map(([start, end]) => (
                    <button
                      key={`${start}-${end}`}
                      type="button"
                      className={
                        settings.textColor === start &&
                        settings.gradientEndColor === end
                          ? 'is-active'
                          : ''
                      }
                      style={{
                        background: `linear-gradient(135deg, ${start}, ${end})`,
                      }}
                      title={`${start} → ${end}`}
                      onClick={() => {
                        updateSetting('textColor', start);
                        updateSetting('gradientEndColor', end);
                      }}
                    />
                  ))}
                  <label className="bst-custom-color">
                    <input
                      type="color"
                      value={settings.gradientEndColor}
                      onChange={(event) =>
                        updateSetting('gradientEndColor', event.target.value)
                      }
                      aria-label="渐变结束颜色"
                    />
                    <span>收尾色</span>
                  </label>
                </div>
              ) : null}

              <div className="gadgets-segmented bst-effect-tabs">
                {EFFECTS.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={settings.effect === value ? 'is-active' : ''}
                    onClick={() => updateSetting('effect', value)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="gadgets-segmented bst-align-tabs">
                {(
                  [
                    ['left', '左对齐'],
                    ['center', '居中'],
                    ['right', '右对齐'],
                  ] as Array<[TextAlign, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={settings.align === value ? 'is-active' : ''}
                    onClick={() => updateSetting('align', value)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="bst-slider-row">
                <div>
                  <span className="gadgets-label">文字大小</span>
                  <small>{settings.fontSize}%</small>
                </div>
                <input
                  className="gadgets-range"
                  type="range"
                  min={7}
                  max={22}
                  step={1}
                  value={settings.fontSize}
                  onChange={(event) =>
                    updateSetting('fontSize', Number(event.target.value))
                  }
                />
              </div>
              <div className="bst-slider-row">
                <div>
                  <span className="gadgets-label">字间距</span>
                  <small>{settings.letterSpacing}px</small>
                </div>
                <input
                  className="gadgets-range"
                  type="range"
                  min={0}
                  max={20}
                  step={1}
                  value={settings.letterSpacing}
                  onChange={(event) =>
                    updateSetting('letterSpacing', Number(event.target.value))
                  }
                />
              </div>
            </section>

            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>动态展示</strong>
                <span>文字内容可循环滚动，页面本身不会横向移动</span>
              </div>
              <button
                type="button"
                className={`bst-toggle-row ${
                  settings.marqueeEnabled ? 'is-active' : ''
                }`}
                onClick={() =>
                  updateSetting('marqueeEnabled', !settings.marqueeEnabled)
                }
              >
                <span>
                  <strong>内容循环滚动</strong>
                  <small>主文字和副文字会无缝横向循环，可导出为 MP4 视频</small>
                </span>
                <i aria-hidden="true" />
              </button>
              {settings.marqueeEnabled ? (
                <div className="bst-slider-row">
                  <div>
                    <span className="gadgets-label">循环时长</span>
                    <small>{settings.marqueeDuration} 秒</small>
                  </div>
                  <input
                    className="gadgets-range"
                    type="range"
                    min={6}
                    max={30}
                    step={1}
                    value={settings.marqueeDuration}
                    onChange={(event) =>
                      updateSetting(
                        'marqueeDuration',
                        Number(event.target.value)
                      )
                    }
                  />
                </div>
              ) : null}

              <div className="gadgets-section-head bst-subhead">
                <strong>导出清晰度</strong>
                <span>MP4 · 固定 60 帧逐帧编码</span>
              </div>
              <div className="gadgets-segmented">
                {(
                  [
                    ['1080p', '1080P 高清'],
                    ['4k', '4K UHD'],
                  ] as Array<[ExportResolution, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={
                      settings.exportResolution === value ? 'is-active' : ''
                    }
                    onClick={() => updateSetting('exportResolution', value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="gadgets-hint bst-preview-note">
                图片为 PNG 无损；视频为 MP4、固定 60FPS（优先 H.264）。4K 对设备性能要求较高，卡顿时可切换 1080P。
              </p>
            </section>

            <section className="gadgets-section">
              <div className="gadgets-section-head">
                <strong>背景与装饰</strong>
                <span>支持渐变主题或上传自己的照片</span>
              </div>
              <div className="bst-bg-grid">
                {BACKGROUNDS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`bst-bg-tile ${
                      settings.backgroundId === preset.id ? 'is-active' : ''
                    }`}
                    onClick={() => {
                      if (preset.id === 'custom') {
                        if (settings.customBackground) {
                          selectBackground('custom');
                        } else {
                          backgroundInputRef.current?.click();
                        }
                      } else {
                        selectBackground(preset.id);
                      }
                    }}
                  >
                    <span
                      className="bst-bg-swatch"
                      style={{
                        background:
                          preset.id === 'custom' &&
                          settings.customBackground
                            ? `url("${settings.customBackground}") center / cover`
                            : preset.preview,
                      }}
                    >
                      {preset.id === 'custom' ? <IconUpload /> : null}
                    </span>
                    <small>{preset.name}</small>
                  </button>
                ))}
              </div>
              <input
                ref={backgroundInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleBackgroundFile}
              />
              <div className="bst-background-actions">
                <button
                  type="button"
                  className="bst-inline-action"
                  disabled={uploadingBackground}
                  onClick={() => backgroundInputRef.current?.click()}
                >
                  <IconUpload />
                  {uploadingBackground ? '正在压缩背景图…' : '上传自定义背景'}
                </button>
                {settings.customBackground ? (
                  <button
                    type="button"
                    className="bst-inline-action is-danger"
                    onClick={() => {
                      setSettings((current) => ({
                        ...current,
                        customBackground: '',
                        backgroundId: 'birthday',
                        backgroundDim: 16,
                      }));
                    }}
                  >
                    清除背景图
                  </button>
                ) : null}
              </div>

              <div className="bst-slider-row">
                <div>
                  <span className="gadgets-label">背景压暗</span>
                  <small>{settings.backgroundDim}%</small>
                </div>
                <input
                  className="gadgets-range"
                  type="range"
                  min={0}
                  max={70}
                  step={1}
                  value={settings.backgroundDim}
                  onChange={(event) =>
                    updateSetting('backgroundDim', Number(event.target.value))
                  }
                />
              </div>

              <div className="gadgets-section-head bst-subhead">
                <strong>装饰元素</strong>
              </div>
              <div className="gadgets-chip-row">
                {DECORATIONS.map(([value, label, symbol]) => (
                  <button
                    key={value}
                    type="button"
                    className={`gadgets-chip ${
                      settings.decoration === value ? 'is-active' : ''
                    }`}
                    onClick={() => updateSetting('decoration', value)}
                  >
                    {symbol} {label}
                  </button>
                ))}
              </div>

              <div className="gadgets-section-head bst-subhead">
                <strong>预览比例</strong>
              </div>
              <div className="gadgets-segmented">
                {(
                  [
                    ['portrait', '竖屏 9:16'],
                    ['landscape', '横屏 16:9'],
                  ] as Array<[Orientation, string]>
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={settings.orientation === value ? 'is-active' : ''}
                    onClick={() => updateSetting('orientation', value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="gadgets-hint bst-preview-note">
                仅影响编辑区预览；全屏展示会自动铺满手机当前横竖屏。
              </p>
            </section>
          </aside>

          <section className="gadgets-card bst-preview-panel">
            <div className="bst-preview-head">
              <div>
                <span className="bst-eyebrow">FULLSCREEN PREVIEW</span>
                <strong>实时预览</strong>
              </div>
              <div className="bst-preview-badges">
                <IconDesktop />
                <span>{activeTemplate.name}</span>
                {settings.marqueeEnabled ? (
                  <b className="bst-loop-badge">循环滚动</b>
                ) : null}
              </div>
            </div>

            <div className="bst-preview-wrap">
              <div
                className={`bst-preview-frame ${
                  settings.orientation === 'landscape' ? 'is-landscape' : ''
                }`}
              >
                <BigTextStage settings={settings} />
              </div>
            </div>

            <div className="bst-preview-actions">
              <Button
                type="primary"
                size="large"
                icon={<IconExpand />}
                onClick={enterPresentation}
              >
                全屏展示
              </Button>
              <Button
                size="large"
                icon={<IconRefresh />}
                onClick={() => applyTemplate(activeTemplate)}
              >
                恢复当前模板
              </Button>
            </div>
            <div className="bst-export-actions">
              <Button
                icon={<IconImage />}
                loading={imageExporting}
                disabled={videoExporting}
                onClick={handleExportImage}
              >
                {imageExporting
                  ? '正在生成高清图片…'
                  : `导出 ${
                      settings.exportResolution === '4k' ? '4K' : '1080P'
                    } 图片`}
              </Button>
              <Button
                icon={<IconVideo />}
                type={videoExporting ? 'primary' : 'tertiary'}
                disabled={
                  imageExporting ||
                  (!settings.marqueeEnabled && !videoExporting)
                }
                title={
                  !settings.marqueeEnabled
                    ? '请先开启内容循环滚动'
                    : undefined
                }
                onClick={handleExportVideo}
              >
                {videoExporting
                  ? `停止并保存 ${videoProgress}%`
                  : '导出 60FPS MP4'}
              </Button>
            </div>
            <p className="bst-export-note">
              图片：PNG 无损 ·{' '}
              {settings.exportResolution === '4k' ? '4K UHD' : '1080P'}
              {' · '}视频：MP4 · 60FPS · 高码率
              {settings.marqueeEnabled
                ? ` · ${settings.marqueeDuration} 秒循环`
                : '（需开启循环滚动）'}
            </p>
            <p className="bst-preview-hint">
              全屏会自动铺满当前屏幕并隐藏页面导航；只有文字内容循环滚动，页面本身不会左右移动。
            </p>
          </section>
        </div>
      </div>

      {presenting
        ? createPortal(
            <div
              className="bst-presentation"
              style={{
                width: `${viewport.width}px`,
                height: `${viewport.height}px`,
              }}
              onPointerMove={revealControls}
              onPointerDown={revealControls}
              onTouchStart={revealControls}
              onClick={revealControls}
            >
              <BigTextStage settings={settings} fullscreen />
              <button
                type="button"
                className={`bst-exit-button ${
                  controlsVisible ? 'is-visible' : ''
                }`}
                onClick={exitPresentation}
              >
                <IconClose />
                退出全屏
              </button>
              <div
                className={`bst-presentation-tip ${
                  controlsVisible ? 'is-visible' : ''
                }`}
              >
                点击屏幕显示操作按钮 · 按 Esc 退出
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
};

const BigTextStage: React.FC<{
  settings: BigTextSettings;
  fullscreen?: boolean;
}> = ({ settings, fullscreen = false }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 360, height: 640 });

  useEffect(() => {
    const element = stageRef.current;
    if (!element) return;
    const update = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const background =
    BACKGROUNDS.find((item) => item.id === settings.backgroundId) ??
    BACKGROUNDS[0];
  const font = FONTS.find((item) => item.id === settings.fontId) ?? FONTS[0];
  const hasCustomBackground =
    settings.backgroundId === 'custom' && Boolean(settings.customBackground);
  const marquee = settings.marqueeEnabled;

  const visibleChars = Math.max(
    1,
    Array.from(settings.text.replace(/\s/g, '')).length
  );
  const explicitLines = Math.max(1, settings.text.split('\n').length);
  const estimatedLines = Math.max(
    explicitLines,
    Math.ceil(visibleChars / 6.5)
  );
  const baseSize = marquee
    ? Math.min(
        size.width * (settings.fontSize / 100) * 1.35,
        size.height * 0.28
      )
    : Math.min(size.width * (settings.fontSize / 100), size.height * 0.24);
  const lineFactor = marquee
    ? 1
    : Math.max(0.64, 1 - (estimatedLines - 1) * 0.12);
  const mainFontSize = Math.max(20, baseSize * lineFactor);
  const subFontSize = Math.max(
    14,
    Math.min(mainFontSize * 0.3, fullscreen ? 42 : 30)
  );
  const scale = Math.max(
    0.7,
    Math.min(2.2, Math.min(size.width, size.height) / 420)
  );
  const letterSpacing =
    settings.letterSpacing *
    Math.max(0.6, Math.min(1.35, size.width / 420));

  const mainStyle = buildMainTextStyle(
    settings,
    background,
    font,
    mainFontSize,
    letterSpacing
  );
  if (marquee) {
    mainStyle.textAlign = 'left';
    mainStyle.whiteSpace = 'nowrap';
    mainStyle.wordBreak = 'normal';
  }
  const subColor = background.light
    ? 'rgba(17, 24, 39, 0.72)'
    : 'rgba(255, 255, 255, 0.88)';
  const subTextStyle: React.CSSProperties = {
    color: subColor,
    fontSize: `${subFontSize}px`,
    textAlign: marquee ? 'left' : settings.align,
    textShadow: background.light ? 'none' : '0 3px 14px rgba(0, 0, 0, 0.38)',
    ...(marquee ? { whiteSpace: 'nowrap' } : {}),
  };

  const stageStyle = {
    background: hasCustomBackground
      ? `#111827 url("${settings.customBackground}") center / cover no-repeat`
      : background.background,
    '--bst-decor-scale': String(scale),
  } as React.CSSProperties;
  const marqueeGap = Math.max(56, Math.round(size.width * 0.16));
  const marqueeItemStyle: React.CSSProperties = {
    minWidth: `${Math.ceil(size.width + marqueeGap)}px`,
    paddingRight: `${marqueeGap}px`,
  };
  const content = (
    <>
      <div className="bst-main-text" style={mainStyle}>
        {settings.text || '输入你的文字'}
      </div>
      {settings.subtext.trim() ? (
        <div className="bst-sub-text" style={subTextStyle}>
          {settings.subtext}
        </div>
      ) : null}
    </>
  );

  return (
    <div
      ref={stageRef}
      className={`bst-stage ${fullscreen ? 'bst-stage--fullscreen' : ''} ${
        marquee ? 'bst-stage--marquee' : ''
      }`}
      style={stageStyle}
    >
      <div
        className="bst-stage__overlay"
        style={{ background: `rgba(0, 0, 0, ${settings.backgroundDim / 100})` }}
      />
      <StageDecorations type={settings.decoration} />
      {marquee ? (
        <div className="bst-marquee">
          <div
            className="bst-marquee__track"
            style={{
              animationDuration: `${Math.max(
                6,
                settings.marqueeDuration
              )}s`,
            }}
          >
            <div className="bst-marquee__item" style={marqueeItemStyle}>
              {content}
            </div>
            <div
              className="bst-marquee__item"
              style={marqueeItemStyle}
              aria-hidden="true"
            >
              {content}
            </div>
          </div>
        </div>
      ) : (
        <div
          className="bst-stage__content"
          style={{
            alignItems:
              settings.align === 'left'
                ? 'flex-start'
                : settings.align === 'right'
                  ? 'flex-end'
                  : 'center',
          }}
        >
          {content}
        </div>
      )}
    </div>
  );
};

function StageDecorations({ type }: { type: DecorationId }) {
  if (type === 'none') return null;

  if (type === 'balloons') {
    return (
      <div className="bst-decor bst-decor--balloons" aria-hidden="true">
        {BALLOONS.map((balloon, index) => (
          <span
            key={index}
            className="bst-balloon"
            style={{
              left: `${balloon.left}%`,
              top: `${balloon.top}%`,
              background: balloon.color,
              transform: `scale(${balloon.scale})`,
            }}
          />
        ))}
      </div>
    );
  }

  if (type === 'confetti') {
    return (
      <div className="bst-decor bst-decor--confetti" aria-hidden="true">
        {PARTICLES.map((particle, index) => (
          <i
            key={index}
            style={{
              left: `${particle.left}%`,
              top: `${particle.top}%`,
              opacity: particle.opacity,
              background: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
              transform: `rotate(${particle.rotate}deg) scale(${particle.scale})`,
            }}
          />
        ))}
      </div>
    );
  }

  if (type === 'stars') {
    return (
      <div className="bst-decor bst-decor--stars" aria-hidden="true">
        {PARTICLES.map((particle, index) => (
          <i
            key={index}
            style={{
              left: `${particle.left}%`,
              top: `${particle.top}%`,
              opacity: particle.opacity,
              transform: `scale(${particle.scale})`,
            }}
          />
        ))}
      </div>
    );
  }

  const symbols =
    type === 'hearts' ? ['♥', '♡', '♥', '♡'] : ['✦', '✧', '✶', '⋆'];

  return (
    <div
      className={`bst-decor bst-decor--${
        type === 'hearts' ? 'hearts' : 'sparkles'
      }`}
      aria-hidden="true"
    >
      {PARTICLES.slice(0, 20).map((particle, index) => (
        <span
          key={index}
          style={{
            left: `${particle.left}%`,
            top: `${particle.top}%`,
            opacity: particle.opacity,
            transform: `rotate(${particle.rotate}deg) scale(${particle.scale})`,
          }}
        >
          {symbols[index % symbols.length]}
        </span>
      ))}
    </div>
  );
}

function buildMainTextStyle(
  settings: BigTextSettings,
  background: BackgroundPreset,
  font: FontPreset,
  fontSize: number,
  letterSpacing: number
): React.CSSProperties {
  const style: React.CSSProperties = {
    fontFamily: font.family,
    fontWeight: font.weight,
    fontSize: `${fontSize}px`,
    lineHeight: 1.16,
    letterSpacing: `${letterSpacing}px`,
    textAlign: settings.align,
    color: settings.gradientEnabled ? 'transparent' : settings.textColor,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
  };

  if (settings.gradientEnabled) {
    style.backgroundImage = `linear-gradient(135deg, ${settings.textColor}, ${settings.gradientEndColor})`;
    style.WebkitBackgroundClip = 'text';
    style.backgroundClip = 'text';
  }

  const accent = settings.gradientEnabled
    ? settings.gradientEndColor
    : settings.textColor;

  if (settings.gradientEnabled && settings.effect !== 'plain') {
    if (settings.effect === 'outline') {
      style.WebkitTextStroke = `1.6px ${background.light ? 'rgba(17,24,39,.65)' : 'rgba(255,255,255,.78)'}`;
      style.paintOrder = 'stroke fill';
    } else {
      const glow = settings.effect === 'shadow' ? 0 : 18;
      const strength = settings.effect === 'neon' ? 2 : 1;
      style.filter = `drop-shadow(0 5px 14px rgba(0,0,0,0.34)) drop-shadow(0 0 ${glow * strength}px ${withAlpha(accent, 0.55)})`;
    }
  } else if (settings.effect === 'shadow') {
    style.textShadow = '0 8px 26px rgba(0, 0, 0, 0.48)';
  } else if (settings.effect === 'glow') {
    style.textShadow = `0 0 18px ${withAlpha(
      accent,
      0.62
    )}, 0 8px 28px rgba(0, 0, 0, 0.34)`;
  } else if (settings.effect === 'neon') {
    style.textShadow = `0 0 8px ${settings.textColor}, 0 0 24px ${accent}, 0 4px 18px rgba(0, 0, 0, 0.35)`;
  } else if (settings.effect === 'outline') {
    style.WebkitTextStroke = `2px ${
      background.light ? 'rgba(17,24,39,.7)' : 'rgba(255,255,255,.82)'
    }`;
    style.paintOrder = 'stroke fill';
  }

  return style;
}

function seeded(index: number, salt: number) {
  const value = Math.sin(index * 12.9898 + salt * 37.719) * 43758.5453;
  return value - Math.floor(value);
}

function withAlpha(color: string, alpha: number) {
  const value = color.trim().replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(value)) return color;
  const red = parseInt(value.slice(0, 2), 16);
  const green = parseInt(value.slice(2, 4), 16);
  const blue = parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

interface CanvasGlow {
  x: number;
  y: number;
  r: number;
  color: string;
  alpha: number;
}

interface CanvasBackgroundSpec {
  colors: string[];
  glows?: CanvasGlow[];
}

const CANVAS_BACKGROUND_SPECS: Record<string, CanvasBackgroundSpec> = {
  birthday: {
    colors: ['#231942', '#3b1d4f', '#13213e'],
    glows: [
      { x: 0.16, y: 0.16, r: 0.3, color: '#ff6b9a', alpha: 0.85 },
      { x: 0.86, y: 0.18, r: 0.28, color: '#ffd166', alpha: 0.72 },
      { x: 0.78, y: 0.88, r: 0.34, color: '#6c8cff', alpha: 0.78 },
    ],
  },
  'black-gold': {
    colors: ['#080808', '#17120b', '#241b0d'],
    glows: [
      { x: 0.5, y: 0.18, r: 0.44, color: '#c49441', alpha: 0.28 },
    ],
  },
  pink: {
    colors: ['#ff8fb5', '#e45b95', '#8e2b67'],
    glows: [
      { x: 0.22, y: 0.18, r: 0.34, color: '#ffd6e8', alpha: 0.85 },
    ],
  },
  cream: {
    colors: ['#fffaf0', '#f5e3c8', '#e5c59d'],
    glows: [
      { x: 0.8, y: 0.15, r: 0.32, color: '#ffffff', alpha: 0.9 },
    ],
  },
  sunset: {
    colors: ['#ffb26b', '#ee6c68', '#50365f'],
    glows: [
      { x: 0.78, y: 0.2, r: 0.3, color: '#ffe091', alpha: 0.9 },
    ],
  },
  ocean: {
    colors: ['#0d3044', '#17526b', '#102237'],
    glows: [
      { x: 0.18, y: 0.18, r: 0.34, color: '#66e0ff', alpha: 0.45 },
    ],
  },
  forest: {
    colors: ['#123f35', '#1e5a43', '#0c2926'],
    glows: [
      { x: 0.8, y: 0.18, r: 0.34, color: '#bff4b1', alpha: 0.45 },
    ],
  },
  midnight: {
    colors: ['#050716', '#101c42', '#25194b'],
    glows: [
      { x: 0.5, y: 0.22, r: 0.36, color: '#705fff', alpha: 0.46 },
    ],
  },
  rainbow: {
    colors: ['#4c6fff', '#8a5cf6', '#f15a8c', '#ff8a5c'],
    glows: [
      { x: 0.16, y: 0.84, r: 0.34, color: '#ff6c94', alpha: 0.82 },
      { x: 0.86, y: 0.16, r: 0.32, color: '#ffda78', alpha: 0.82 },
    ],
  },
  white: {
    colors: ['#ffffff', '#f5f4f0'],
  },
  custom: {
    colors: ['#111827', '#1f2937'],
  },
};

interface BigTextCanvasOptions {
  backgroundImage?: HTMLImageElement | null;
  baseCanvas?: HTMLCanvasElement;
  marqueeProgress?: number;
  forceStatic?: boolean;
}

function getExportDimensions(
  orientation: Orientation,
  resolution: ExportResolution
) {
  const shortEdge = resolution === '4k' ? 2160 : 1080;
  return orientation === 'portrait'
    ? { width: shortEdge, height: Math.round((shortEdge * 16) / 9) }
    : { width: Math.round((shortEdge * 16) / 9), height: shortEdge };
}

function renderBigTextFrame(
  context: CanvasRenderingContext2D,
  settings: BigTextSettings,
  width: number,
  height: number,
  options: BigTextCanvasOptions = {}
) {
  const font = FONTS.find((item) => item.id === settings.fontId) ?? FONTS[0];
  const uiScale = Math.min(width, height) / 390;
  const marquee = settings.marqueeEnabled && !options.forceStatic;

  context.clearRect(0, 0, width, height);
  if (options.baseCanvas) {
    context.drawImage(options.baseCanvas, 0, 0);
  } else {
    renderBigTextBase(context, settings, width, height, options.backgroundImage);
  }

  if (marquee) {
    drawCanvasMarqueeText(context, settings, font, width, height, uiScale, options);
  } else {
    drawCanvasStaticText(context, settings, font, width, height, uiScale);
  }
}

function renderBigTextBase(
  context: CanvasRenderingContext2D,
  settings: BigTextSettings,
  width: number,
  height: number,
  backgroundImage?: HTMLImageElement | null
) {
  drawCanvasBackground(context, width, height, settings, backgroundImage);
  if (settings.backgroundDim > 0) {
    context.fillStyle = `rgba(0, 0, 0, ${settings.backgroundDim / 100})`;
    context.fillRect(0, 0, width, height);
  }
  drawCanvasDecorations(context, width, height, settings.decoration);
}

function drawCanvasBackground(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  settings: BigTextSettings,
  backgroundImage?: HTMLImageElement | null
) {
  const spec =
    CANVAS_BACKGROUND_SPECS[settings.backgroundId] ??
    CANVAS_BACKGROUND_SPECS.custom;
  if (
    settings.backgroundId === 'custom' &&
    settings.customBackground &&
    backgroundImage
  ) {
    drawCanvasImageCover(context, backgroundImage, 0, 0, width, height);
    return;
  }

  const gradient = context.createLinearGradient(0, 0, width, height);
  spec.colors.forEach((color, index) => {
    const stop =
      spec.colors.length === 1 ? 0 : index / (spec.colors.length - 1);
    gradient.addColorStop(stop, color);
  });
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  spec.glows?.forEach((glow) => {
    const x = width * glow.x;
    const y = height * glow.y;
    const radius = Math.max(width, height) * glow.r;
    const radial = context.createRadialGradient(x, y, 0, x, y, radius);
    radial.addColorStop(0, withAlpha(glow.color, glow.alpha));
    radial.addColorStop(1, withAlpha(glow.color, 0));
    context.fillStyle = radial;
    context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  });
}

function drawCanvasDecorations(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  type: DecorationId
) {
  if (type === 'none') return;
  const scale = Math.min(width, height) / 420;

  if (type === 'balloons') {
    BALLOONS.forEach((balloon) => {
      const s = scale * balloon.scale;
      const x = (balloon.left / 100) * width;
      const y = (balloon.top / 100) * height;
      const balloonWidth = 46 * s;
      const balloonHeight = 58 * s;
      context.save();
      context.globalAlpha = 0.76;
      context.fillStyle = balloon.color;
      context.beginPath();
      context.ellipse(
        x + balloonWidth / 2,
        y + balloonHeight / 2,
        balloonWidth / 2,
        balloonHeight / 2,
        0,
        0,
        Math.PI * 2
      );
      context.fill();
      context.beginPath();
      context.moveTo(x + balloonWidth / 2 - 4 * s, y + balloonHeight - s);
      context.lineTo(x + balloonWidth / 2 + 4 * s, y + balloonHeight - s);
      context.lineTo(x + balloonWidth / 2, y + balloonHeight + 7 * s);
      context.closePath();
      context.fill();
      context.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      context.lineWidth = Math.max(1, 1.2 * s);
      context.beginPath();
      context.moveTo(x + balloonWidth / 2, y + balloonHeight + 7 * s);
      context.quadraticCurveTo(
        x + balloonWidth / 2 + 10 * s,
        y + balloonHeight + 28 * s,
        x + balloonWidth / 2 + 5 * s,
        y + balloonHeight + 52 * s
      );
      context.stroke();
      context.restore();
    });
    return;
  }

  if (type === 'confetti') {
    PARTICLES.forEach((particle, index) => {
      context.save();
      context.globalAlpha = particle.opacity;
      context.translate(
        (particle.left / 100) * width,
        (particle.top / 100) * height
      );
      context.rotate((particle.rotate * Math.PI) / 180);
      context.scale(particle.scale, particle.scale);
      context.fillStyle = CONFETTI_COLORS[index % CONFETTI_COLORS.length];
      context.fillRect(-3.5 * scale, -7 * scale, 7 * scale, 14 * scale);
      context.restore();
    });
    return;
  }

  if (type === 'stars') {
    PARTICLES.forEach((particle) => {
      context.save();
      context.globalAlpha = particle.opacity;
      const radius = 2.1 * scale * particle.scale;
      context.fillStyle = '#ffffff';
      context.shadowColor = 'rgba(255, 255, 255, 0.9)';
      context.shadowBlur = 9 * scale;
      context.beginPath();
      context.arc(
        (particle.left / 100) * width,
        (particle.top / 100) * height,
        radius,
        0,
        Math.PI * 2
      );
      context.fill();
      context.restore();
    });
    return;
  }

  const symbols =
    type === 'hearts' ? ['♥', '♡', '♥', '♡'] : ['✦', '✧', '✶', '⋆'];
  const fontSize = (type === 'hearts' ? 22 : 18) * scale;
  context.save();
  context.font = `600 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle =
    type === 'hearts'
      ? 'rgba(255, 255, 255, 0.82)'
      : 'rgba(255, 255, 255, 0.88)';
  PARTICLES.slice(0, 20).forEach((particle, index) => {
    context.save();
    context.globalAlpha = particle.opacity;
    context.translate(
      (particle.left / 100) * width,
      (particle.top / 100) * height
    );
    context.rotate((particle.rotate * Math.PI) / 180);
    context.scale(particle.scale, particle.scale);
    context.fillText(symbols[index % symbols.length], 0, 0);
    context.restore();
  });
  context.restore();
}

function drawCanvasStaticText(
  context: CanvasRenderingContext2D,
  settings: BigTextSettings,
  font: FontPreset,
  width: number,
  height: number,
  uiScale: number
) {
  const background =
    BACKGROUNDS.find((item) => item.id === settings.backgroundId) ??
    BACKGROUNDS[0];
  const mainText = settings.text || '输入你的文字';
  const subText = settings.subtext.trim();
  const visibleChars = Math.max(
    1,
    Array.from(mainText.replace(/\s/g, '')).length
  );
  const explicitLines = Math.max(1, mainText.split('\n').length);
  const estimatedLines = Math.max(
    explicitLines,
    Math.ceil(visibleChars / 6.5)
  );
  const lineFactor = Math.max(0.64, 1 - (estimatedLines - 1) * 0.12);
  const maxWidth = width * 0.88;
  const left = width * 0.06;
  const right = width * 0.94;
  const center = width * 0.5;
  let fitScale = 1;
  let mainSize = 0;
  let subSize = 0;
  let letterSpacing = 0;
  let subSpacing = 0;
  let mainLines: string[] = [mainText];
  let subLines: string[] = [];
  let mainLineHeight = 0;
  let subLineHeight = 0;
  let gap = 0;
  let totalHeight = 0;

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const baseSize =
      Math.min(
        width * (settings.fontSize / 100),
        height * 0.24
      ) * fitScale;
    mainSize = Math.max(20 * uiScale * fitScale, baseSize * lineFactor);
    subSize = Math.max(
      14 * uiScale * fitScale,
      Math.min(mainSize * 0.3, 42 * uiScale * fitScale)
    );
    letterSpacing =
      settings.letterSpacing * (Math.min(width, height) / 420) * fitScale;
    subSpacing = subSize * 0.08;

    context.font = `${font.weight} ${mainSize}px ${font.family}`;
    mainLines = wrapCanvasText(context, mainText, maxWidth, letterSpacing);
    context.font = `600 ${subSize}px Inter, "PingFang SC", "Microsoft YaHei", sans-serif`;
    subLines = subText
      ? wrapCanvasText(context, subText, maxWidth * 0.92, subSpacing)
      : [];
    mainLineHeight = mainSize * 1.16;
    subLineHeight = subSize * 1.6;
    gap = subLines.length
      ? Math.max(8 * uiScale, Math.min(width * 0.032, 20 * uiScale * fitScale))
      : 0;
    totalHeight =
      mainLines.length * mainLineHeight +
      gap +
      subLines.length * subLineHeight;
    if (totalHeight <= height * 0.88) break;
    fitScale *= 0.86;
  }

  let cursorY = (height - totalHeight) / 2;
  const mainPaint = buildCanvasTextPaint(
    context,
    settings,
    background,
    width,
    height,
    uiScale
  );
  context.font = `${font.weight} ${mainSize}px ${font.family}`;
  mainLines.forEach((line) => {
    const lineWidth = measureCanvasText(context, line, letterSpacing);
    const x = resolveCanvasTextX(
      settings.align,
      left,
      center,
      right,
      lineWidth
    );
    drawCanvasSpacedText(
      context,
      line,
      x,
      cursorY + mainLineHeight / 2,
      letterSpacing,
      mainPaint
    );
    cursorY += mainLineHeight;
  });

  if (subLines.length) {
    cursorY += gap;
    context.font = `600 ${subSize}px Inter, "PingFang SC", "Microsoft YaHei", sans-serif`;
    const subPaint: CanvasTextPaint = {
      fill: background.light
        ? 'rgba(17, 24, 39, 0.72)'
        : 'rgba(255, 255, 255, 0.88)',
      stroke: null,
      strokeWidth: 0,
      shadowColor: background.light ? 'transparent' : 'rgba(0, 0, 0, 0.38)',
      shadowBlur: background.light ? 0 : 10 * uiScale,
      shadowOffsetY: background.light ? 0 : 3 * uiScale,
    };
    subLines.forEach((line) => {
      const lineWidth = measureCanvasText(context, line, subSpacing);
      const x = resolveCanvasTextX(
        settings.align,
        left,
        center,
        right,
        lineWidth
      );
      drawCanvasSpacedText(
        context,
        line,
        x,
        cursorY + subLineHeight / 2,
        subSpacing,
        subPaint
      );
      cursorY += subLineHeight;
    });
  }
}

function drawCanvasMarqueeText(
  context: CanvasRenderingContext2D,
  settings: BigTextSettings,
  font: FontPreset,
  width: number,
  height: number,
  uiScale: number,
  options: BigTextCanvasOptions
) {
  const background =
    BACKGROUNDS.find((item) => item.id === settings.backgroundId) ??
    BACKGROUNDS[0];
  const mainText = (settings.text || '输入你的文字').replace(/\n+/g, ' ');
  const subText = settings.subtext.replace(/\n+/g, ' ').trim();
  const mainSize = Math.max(
    20 * uiScale,
    Math.min(
      width * (settings.fontSize / 100) * 1.35,
      height * 0.28
    )
  );
  const subSize = Math.max(
    14 * uiScale,
    Math.min(mainSize * 0.3, 42 * uiScale)
  );
  const letterSpacing =
    settings.letterSpacing * (Math.min(width, height) / 420);
  const subSpacing = subSize * 0.08;

  context.font = `${font.weight} ${mainSize}px ${font.family}`;
  const mainWidth = measureCanvasText(context, mainText, letterSpacing);
  context.font = `600 ${subSize}px Inter, "PingFang SC", "Microsoft YaHei", sans-serif`;
  const subWidth = subText
    ? measureCanvasText(context, subText, subSpacing)
    : 0;
  const gapX = Math.max(56 * uiScale, width * 0.16);
  const itemWidth = Math.max(1, mainWidth, subWidth) + gapX;
  const progress =
    (((options.marqueeProgress ?? 0) % 1) + 1) % 1;
  const offset = -progress * itemWidth;
  const mainLineHeight = mainSize * 1.16;
  const subLineHeight = subSize * 1.6;
  const gapY = subText
    ? Math.max(8 * uiScale, Math.min(width * 0.032, 20 * uiScale))
    : 0;
  const totalHeight = mainLineHeight + gapY + subLineHeight;
  const top = (height - totalHeight) / 2;
  const mainPaint = buildCanvasTextPaint(
    context,
    settings,
    background,
    width,
    height,
    uiScale
  );
  const subPaint: CanvasTextPaint = {
    fill: background.light
      ? 'rgba(17, 24, 39, 0.72)'
      : 'rgba(255, 255, 255, 0.88)',
    stroke: null,
    strokeWidth: 0,
    shadowColor: background.light ? 'transparent' : 'rgba(0, 0, 0, 0.38)',
    shadowBlur: background.light ? 0 : 10 * uiScale,
    shadowOffsetY: background.light ? 0 : 3 * uiScale,
  };

  const copies = Math.ceil(width / itemWidth) + 1;
  for (let copy = 0; copy < copies; copy += 1) {
    const x = offset + copy * itemWidth;
    if (x >= width || x + itemWidth <= 0) continue;
    context.font = `${font.weight} ${mainSize}px ${font.family}`;
    drawCanvasSpacedText(
      context,
      mainText,
      x,
      top + mainLineHeight / 2,
      letterSpacing,
      mainPaint
    );
    if (subText) {
      context.font = `600 ${subSize}px Inter, "PingFang SC", "Microsoft YaHei", sans-serif`;
      drawCanvasSpacedText(
        context,
        subText,
        x,
        top + mainLineHeight + gapY + subLineHeight / 2,
        subSpacing,
        subPaint
      );
    }
  }
}

interface CanvasTextPaint {
  fill: string | CanvasGradient;
  stroke: string | null;
  strokeWidth: number;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetY: number;
}

function buildCanvasTextPaint(
  context: CanvasRenderingContext2D,
  settings: BigTextSettings,
  background: BackgroundPreset,
  width: number,
  height: number,
  uiScale: number
): CanvasTextPaint {
  let fill: string | CanvasGradient = settings.textColor;
  if (settings.gradientEnabled) {
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, settings.textColor);
    gradient.addColorStop(1, settings.gradientEndColor);
    fill = gradient;
  }
  const accent = settings.gradientEnabled
    ? settings.gradientEndColor
    : settings.textColor;
  const paint: CanvasTextPaint = {
    fill,
    stroke: null,
    strokeWidth: 0,
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetY: 0,
  };

  if (settings.effect === 'outline') {
    paint.stroke = background.light
      ? 'rgba(17, 24, 39, 0.7)'
      : 'rgba(255, 255, 255, 0.82)';
    paint.strokeWidth = 2 * uiScale;
  } else if (settings.effect === 'shadow') {
    paint.shadowColor = 'rgba(0, 0, 0, 0.48)';
    paint.shadowBlur = 24 * uiScale;
    paint.shadowOffsetY = 8 * uiScale;
  } else if (settings.effect === 'glow') {
    paint.shadowColor = withAlpha(accent, 0.62);
    paint.shadowBlur = 24 * uiScale;
    paint.shadowOffsetY = 4 * uiScale;
  } else if (settings.effect === 'neon') {
    paint.shadowColor = accent;
    paint.shadowBlur = 28 * uiScale;
  }

  return paint;
}

function drawCanvasSpacedText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  letterSpacing: number,
  paint: CanvasTextPaint
) {
  const chars = Array.from(text);
  if (!chars.length) return;
  context.save();
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.fillStyle = paint.fill;
  context.shadowColor = paint.shadowColor;
  context.shadowBlur = paint.shadowBlur;
  context.shadowOffsetY = paint.shadowOffsetY;
  if (paint.stroke) {
    context.strokeStyle = paint.stroke;
    context.lineWidth = paint.strokeWidth;
  }

  let cursorX = x;
  chars.forEach((char, index) => {
    if (paint.stroke) context.strokeText(char, cursorX, y);
    context.fillText(char, cursorX, y);
    cursorX += context.measureText(char).width;
    if (index < chars.length - 1) cursorX += letterSpacing;
  });
  context.restore();
}

function wrapCanvasText(
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacing: number
) {
  const lines: string[] = [];
  text.split('\n').forEach((paragraph) => {
    const chars = Array.from(paragraph);
    let current = '';
    let currentWidth = 0;
    chars.forEach((char) => {
      const charWidth = context.measureText(char).width;
      const nextWidth =
        currentWidth + (current ? letterSpacing : 0) + charWidth;
      if (current && nextWidth > maxWidth) {
        lines.push(current);
        current = char;
        currentWidth = charWidth;
      } else {
        current += char;
        currentWidth = nextWidth;
      }
    });
    lines.push(current);
  });
  return lines.length ? lines : [''];
}

function measureCanvasText(
  context: CanvasRenderingContext2D,
  text: string,
  letterSpacing: number
) {
  const chars = Array.from(text);
  if (!chars.length) return 0;
  return (
    chars.reduce((sum, char) => sum + context.measureText(char).width, 0) +
    letterSpacing * Math.max(0, chars.length - 1)
  );
}

function resolveCanvasTextX(
  align: TextAlign,
  left: number,
  center: number,
  right: number,
  width: number
) {
  if (align === 'left') return left;
  if (align === 'right') return right - width;
  return center - width / 2;
}

function drawCanvasImageCover(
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

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '操作失败，请稍后重试';
}

function loadSettings(): BigTextSettings {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<BigTextSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      text: typeof parsed.text === 'string' ? parsed.text : DEFAULT_SETTINGS.text,
      subtext:
        typeof parsed.subtext === 'string'
          ? parsed.subtext
          : DEFAULT_SETTINGS.subtext,
      fontId: FONTS.some((font) => font.id === parsed.fontId)
        ? (parsed.fontId as FontId)
        : DEFAULT_SETTINGS.fontId,
      effect: EFFECTS.some(([id]) => id === parsed.effect)
        ? (parsed.effect as EffectId)
        : DEFAULT_SETTINGS.effect,
      align: ['left', 'center', 'right'].includes(String(parsed.align))
        ? (parsed.align as TextAlign)
        : DEFAULT_SETTINGS.align,
      backgroundId: BACKGROUNDS.some((item) => item.id === parsed.backgroundId)
        ? (parsed.backgroundId as BackgroundId)
        : DEFAULT_SETTINGS.backgroundId,
      decoration: DECORATIONS.some(([id]) => id === parsed.decoration)
        ? (parsed.decoration as DecorationId)
        : DEFAULT_SETTINGS.decoration,
      orientation: parsed.orientation === 'landscape' ? 'landscape' : 'portrait',
      fontSize: clamp(Number(parsed.fontSize), 7, 22, DEFAULT_SETTINGS.fontSize),
      letterSpacing: clamp(
        Number(parsed.letterSpacing),
        0,
        20,
        DEFAULT_SETTINGS.letterSpacing
      ),
      backgroundDim: clamp(
        Number(parsed.backgroundDim),
        0,
        70,
        DEFAULT_SETTINGS.backgroundDim
      ),
      gradientEnabled:
        typeof parsed.gradientEnabled === 'boolean'
          ? parsed.gradientEnabled
          : DEFAULT_SETTINGS.gradientEnabled,
      textColor:
        typeof parsed.textColor === 'string' && /^#[0-9a-f]{6}$/i.test(parsed.textColor)
          ? parsed.textColor
          : DEFAULT_SETTINGS.textColor,
      gradientEndColor:
        typeof parsed.gradientEndColor === 'string' &&
        /^#[0-9a-f]{6}$/i.test(parsed.gradientEndColor)
          ? parsed.gradientEndColor
          : DEFAULT_SETTINGS.gradientEndColor,
      customBackground:
        typeof parsed.customBackground === 'string'
          ? parsed.customBackground
          : '',
      marqueeEnabled:
        typeof parsed.marqueeEnabled === 'boolean'
          ? parsed.marqueeEnabled
          : DEFAULT_SETTINGS.marqueeEnabled,
      marqueeDuration: clamp(
        Number(parsed.marqueeDuration),
        6,
        30,
        DEFAULT_SETTINGS.marqueeDuration
      ),
      exportResolution: parsed.exportResolution === '1080p' ? '1080p' : '4k',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings: BigTextSettings) {
  const key = storageKey();
  try {
    localStorage.setItem(key, JSON.stringify(settings));
  } catch {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ ...settings, customBackground: '' })
      );
    } catch {
      // 浏览器存储空间不足时仍可继续编辑和全屏展示。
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

function clamp(value: number, min: number, max: number, fallback: number) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function readViewportSize() {
  if (typeof window === 'undefined') return { width: 390, height: 844 };
  const viewport = window.visualViewport;
  return {
    width: Math.round(viewport?.width || window.innerWidth || 390),
    height: Math.round(viewport?.height || window.innerHeight || 844),
  };
}

export default BigScreenTextPage;
