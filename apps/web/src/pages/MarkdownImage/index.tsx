import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Checkbox,
  Dropdown,
  Input,
  Spin,
  Tag,
  Toast,
  Typography,
} from '@douyinfe/semi-ui';
import {
  IconCopy,
  IconDownload,
  IconImage,
  IconMaximize,
  IconMinimize,
  IconRefresh,
  IconUpload,
} from '@douyinfe/semi-icons';
import { toBlob, toJpeg, toPng, toSvg } from 'html-to-image';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import rehypeStringify from 'rehype-stringify';
import DOMPurify from 'dompurify';
import 'katex/dist/katex.min.css';
import { useLocation, useNavigate } from 'react-router-dom';
import { JwtHelper } from '@/utils/jwt';
import MarkdownAIAssistant from '@/components/MarkdownAI';
import { PHOTOGRAPHY_PLAN_TEMPLATE } from '@/common/photographyPlanTemplate';
import type { PlanMarkdownImportState } from '@/common/planMarkdown';
import { useLoginGuard } from '@/hooks/useLoginGuard';
import { getToken } from '@/utils/storage';
import { enhanceMarkdownImages } from '@/utils/markdownImages';
import {
  deleteImageLibraryFile,
  fetchImageLibrary,
  uploadImageLibraryFile,
} from '@/api/ImageLibrary';
import ImageLibraryModal from './components/ImageLibraryModal';

const { Text } = Typography;

type ThemeId =
  | 'minimal'
  | 'warm'
  | 'ocean'
  | 'morandi'
  | 'magazine'
  | 'cyber'
  | 'paper'
  | 'forest'
  | 'sakura'
  | 'rose'
  | 'berry';
type PatternId = 'none' | 'dots' | 'grid' | 'aurora';
type SplitMode = 'single' | 'auto' | 'divider';

const AUTO_SPLIT_HEIGHTS = [960, 1200, 1500] as const;
const EXPORT_MAX_PIXEL_RATIO = 6;
const EXPORT_MAX_CANVAS_SIDE = 16384;
const EXPORT_MAX_CANVAS_PIXELS = 16_000_000;
const EMPTY_PREVIEW_HTML =
  '<h1>开始输入 Markdown</h1><p>右侧选择主题、拆分方式与画布设置。</p>';

interface ThemeDefinition {
  id: ThemeId;
  name: string;
  description: string;
  background: string;
  accent: string;
  foreground: string;
}

interface MarkdownImageSettings {
  theme: ThemeId;
  splitMode: SplitMode;
  autoHeight: number;
  width: number;
  padding: number;
  radius: number;
  fontSize: number;
  pattern: PatternId;
  showBorder: boolean;
  showFooter: boolean;
}

interface MarkdownImageState {
  version: 1;
  markdown: string;
  settings: MarkdownImageSettings;
}

const STORAGE_PREFIX = 'fishdream:markdown-image:v1:';

const THEMES: ThemeDefinition[] = [
  {
    id: 'minimal',
    name: '极简白',
    description: '干净、专业、适合知识分享',
    background: '#ffffff',
    accent: '#2563eb',
    foreground: '#162033',
  },
  {
    id: 'warm',
    name: '暖阳',
    description: '柔和暖色，阅读友好',
    background: '#fff8f1',
    accent: '#f97316',
    foreground: '#4a2f24',
  },
  {
    id: 'ocean',
    name: '深海',
    description: '深色背景与青蓝强调',
    background: '#0d1b2a',
    accent: '#4fd1c5',
    foreground: '#e9f4f4',
  },
  {
    id: 'morandi',
    name: '莫兰迪',
    description: '低饱和高级灰与柔雾色',
    background: '#f0eeea',
    accent: '#8a7866',
    foreground: '#44413d',
  },
  {
    id: 'magazine',
    name: '杂志',
    description: '强标题与专业编辑排版',
    background: '#f8f5ef',
    accent: '#c2410c',
    foreground: '#25211c',
  },
  {
    id: 'cyber',
    name: '赛博',
    description: '霓虹渐变与科技感',
    background: '#0b1020',
    accent: '#67e8f9',
    foreground: '#eef2ff',
  },
  {
    id: 'paper',
    name: '纸张',
    description: '书页纹理与沉稳学术风',
    background: '#fbf7ed',
    accent: '#7c5c3b',
    foreground: '#3f372d',
  },
  {
    id: 'forest',
    name: '森系',
    description: '自然绿意与轻户外质感',
    background: '#f1f7ef',
    accent: '#2f855a',
    foreground: '#243a2d',
  },
];

const PINK_THEMES: ThemeDefinition[] = [
  {
    id: 'sakura',
    name: '樱花粉',
    description: '轻盈柔粉，适合生活、美妆与日常分享',
    background: '#fff5f8',
    accent: '#e85d8f',
    foreground: '#4b2837',
  },
  {
    id: 'rose',
    name: '玫瑰粉',
    description: '浓郁玫红与花瓣底色，适合品牌与情绪内容',
    background: '#fff0f3',
    accent: '#be123c',
    foreground: '#491b2a',
  },
  {
    id: 'berry',
    name: '莓果粉',
    description: '深莓夜色搭配柔亮粉光，适合夜间氛围内容',
    background: '#24121b',
    accent: '#fb7185',
    foreground: '#fff1f5',
  },
];

const ALL_THEMES = [...THEMES, ...PINK_THEMES];

const DEFAULT_SETTINGS: MarkdownImageSettings = {
  theme: 'minimal',
  splitMode: 'auto',
  autoHeight: 1200,
  width: 420,
  padding: 32,
  radius: 22,
  fontSize: 15,
  pattern: 'none',
  showBorder: true,
  showFooter: true,
};

const SAMPLE_MARKDOWN = `# 把想法变成一张好看的图片

Markdown 不只是文档格式，也可以成为稳定、清晰、适合分享的视觉内容。

> 输入 Markdown，实时预览，一键导出高质量图片。

## 核心能力

- **11 套主题**：极简、暖阳、深海、莫兰迪、杂志、赛博、纸张、森系，以及樱花粉、玫瑰粉、莓果粉
- **多图拆分**：系统按内容块自动分页，也可用单独一行的 \`---\` 手动拆分
- 支持表格、任务列表、引用、代码和数学公式
- PNG、JPG、SVG、ZIP 打包导出与复制图片
- 自定义宽度、留白、圆角、边框和页脚

## 数据展示

| 功能 | 状态 |
| --- | --- |
| 实时预览 | ✅ |
| 多主题 | ✅ |
| 高清导出 | ✅ |

### 一段代码

\`\`\`ts
const idea = "Markdown";
const output = "Image";
console.log(\`\${idea} → \${output}\`);
\`\`\`

---

现在开始编辑你的内容。`;

const TEMPLATES = [
  {
    key: 'knowledge',
    label: '知识卡片',
    content: SAMPLE_MARKDOWN,
  },
  {
    key: 'photography',
    label: '摄影方案',
    content: PHOTOGRAPHY_PLAN_TEMPLATE,
  },
  {
    key: 'product',
    label: '产品介绍',
    content: `# 一个更高效的工作方式

## 为什么选择我们

- 更快的处理速度
- 更清晰的结果
- 更稳定的使用体验

> 让复杂工作变得简单。

## 核心功能

| 能力 | 说明 |
| --- | --- |
| 自动处理 | 减少重复劳动 |
| 智能分析 | 快速发现重点 |
| 一键导出 | 即刻分享成果 |`,
  },
  {
    key: 'meeting',
    label: '会议纪要',
    content: `# 产品周会纪要

**时间：** 2026-12-13  
**参会人：** 产品、研发、设计

## 本周结论

- 完成首页改版评审
- 确定新版本发布范围
- 风险项在本周五前关闭

## 待办事项

- [ ] 产品补充验收标准
- [ ] 研发完成接口联调
- [x] 设计交付最终稿

## 风险与问题

> 当前核心风险是验收时间不足。`,
  },
  {
    key: 'study',
    label: '学习笔记',
    content: `# 思维模型：第一性原理

## 是什么

从最基本、不可再简化的事实出发，重新推导解决方案。

## 怎么做

1. 识别当前假设
2. 拆解到基础事实
3. 从事实重新构建方案
4. 验证结果

## 适用场景

- 成本结构优化
- 产品创新
- 复杂决策

> 不要问别人怎么做，先问事情本质上是什么。`,
  },
];

const MarkdownImagePage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { authed, requireLogin } = useLoginGuard();
  const importState = location.state as PlanMarkdownImportState | null;
  const importedMarkdown = importState?.importedMarkdown?.trim()
    ? importState.importedMarkdown
    : '';
  const initial = useMemo(loadMarkdownImageState, []);
  const [markdown, setMarkdown] = useState(
    importedMarkdown || initial.markdown
  );
  const [settings, setSettings] = useState(initial.settings);
  const [pages, setPages] = useState<string[]>([]);
  const [rendering, setRendering] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [wordCount, setWordCount] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [imageLibrary, setImageLibrary] = useState<
    Api.ImageLibrary.ImageItem[]
  >([]);
  const [imageLibraryOpen, setImageLibraryOpen] = useState(false);
  const [imageLibraryLoading, setImageLibraryLoading] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const savedSelectionRef = useRef<{ start: number; end: number } | null>(
    null
  );
  const markdownRef = useRef(markdown);
  markdownRef.current = markdown;
  const isFullscreen =
    new URLSearchParams(location.search).get('fullscreen') === '1';

  const activeTheme =
    ALL_THEMES.find((theme) => theme.id === settings.theme) ?? ALL_THEMES[0];

  useEffect(() => {
    saveMarkdownImageState({
      version: 1,
      markdown,
      settings,
    });
  }, [markdown, settings]);

  useEffect(() => {
    const incoming = location.state as PlanMarkdownImportState | null;
    if (!incoming?.importedMarkdown?.trim()) return;
    Toast.success(
      `已导入${incoming.importedSource || '策划'}内容，可直接编辑并导出图片`
    );
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: null,
    });
  }, [location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    let active = true;
    setRendering(true);
    buildPreviewPages(markdown, settings)
      .then((result) => {
        if (active) {
          setPages(result);
          setWordCount(countText(markdown));
        }
      })
      .catch((error) => {
        if (active) {
          setPages([EMPTY_PREVIEW_HTML]);
          Toast.error(`排版失败：${errorMessage(error)}`);
        }
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
    };
    // 仅布局和拆分设置会影响分页；主题、纹理、圆角只改变样式。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    markdown,
    settings.splitMode,
    settings.autoHeight,
    settings.width,
    settings.padding,
    settings.fontSize,
    settings.showBorder,
    settings.showFooter,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(renderMermaidDiagrams, 80);
    return () => window.clearTimeout(timer);
  }, [pages]);

  const updateSetting = <K extends keyof MarkdownImageSettings>(
    key: K,
    value: MarkdownImageSettings[K]
  ) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const refreshImageLibrary = useCallback(async (silent = false) => {
    if (!authed) {
      setImageLibrary([]);
      setImageLibraryLoading(false);
      return;
    }
    if (!silent) setImageLibraryLoading(true);
    try {
      const response = await fetchImageLibrary();
      if (response.data) {
        setImageLibrary(response.data.images || []);
      } else if (!silent) {
        Toast.error(errorMessage(response.error || '加载图片库失败'));
      }
    } catch (error) {
      if (!silent) {
        Toast.error(`加载图片库失败：${errorMessage(error)}`);
      }
    } finally {
      if (!silent) setImageLibraryLoading(false);
    }
  }, [authed]);

  useEffect(() => {
    void refreshImageLibrary(true);
  }, [refreshImageLibrary]);

  const currentSelection = () => {
    const textarea = textareaRef.current;
    if (!textarea) return undefined;
    return {
      start: textarea.selectionStart,
      end: textarea.selectionEnd,
    };
  };

  const rememberSelection = () => {
    const selection = currentSelection();
    if (selection) savedSelectionRef.current = selection;
  };

  const insertImagesIntoMarkdown = (
    items: Array<{ image: Api.ImageLibrary.ImageItem; alt?: string }>,
    selection?: { start: number; end: number }
  ) => {
    if (!items.length) return;
    const text = markdownRef.current;
    const textarea = textareaRef.current;
    const rawStart = selection?.start ?? textarea?.selectionStart ?? text.length;
    const rawEnd = selection?.end ?? textarea?.selectionEnd ?? rawStart;
    const start = Math.max(0, Math.min(text.length, rawStart));
    const end = Math.max(start, Math.min(text.length, rawEnd));
    const imageMarkdown = items
      .map(
        ({ image, alt }) =>
          `![${escapeImageAlt(alt || image.fileName)}](${image.url})`
      )
      .join('\n\n');
    const before = text.slice(0, start).replace(/\s+$/, '');
    const after = text.slice(end).replace(/^\s+/, '');
    const prefix = before ? '\n\n' : '';
    const suffix = after ? '\n\n' : '';
    const next = `${before}${prefix}${imageMarkdown}${suffix}${after}`;
    const caret = before.length + prefix.length + imageMarkdown.length;
    markdownRef.current = next;
    setMarkdown(next);
    window.requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(caret, caret);
    });
  };

  const uploadFilesToLibrary = async (files: File[]) => {
    if (!requireLogin('上传图片到素材库')) return [];
    const normalized = files.map((file, index) =>
      normalizeImageFile(file, index)
    );
    for (const file of normalized) {
      if (!file.type.startsWith('image/')) {
        throw new Error(`「${file.name}」不是图片文件`);
      }
      if (file.size > 8 * 1024 * 1024) {
        throw new Error(`图片「${file.name}」不能超过 8MB`);
      }
    }
    setImageUploading(true);
    const uploaded: Api.ImageLibrary.ImageItem[] = [];
    try {
      for (const file of normalized) {
        const response = await uploadImageLibraryFile(file);
        if (response.error || !response.data) {
          throw new Error(
            errorMessage(response.error || `图片「${file.name}」上传失败`)
          );
        }
        uploaded.push(response.data);
        setImageLibrary((previous) => [
          response.data!,
          ...previous.filter(
            (item) => item.imageId !== response.data!.imageId
          ),
        ]);
      }
      return uploaded;
    } finally {
      setImageUploading(false);
    }
  };

  const uploadAndInsertImages = async (
    files: File[],
    selection?: { start: number; end: number }
  ) => {
    if (!files.length) return;
    try {
      const uploaded = await uploadFilesToLibrary(files);
      if (!uploaded.length) return;
      insertImagesIntoMarkdown(
        uploaded.map((image) => ({ image })),
        selection
      );
      Toast.success(
        uploaded.length > 1
          ? `已上传并插入 ${uploaded.length} 张图片`
          : `图片已上传并插入：${uploaded[0].fileName}`
      );
    } catch (error) {
      Toast.error(errorMessage(error));
    }
  };

  const openImageLibrary = () => {
    if (!requireLogin('使用图片素材库')) return;
    rememberSelection();
    setImageLibraryOpen(true);
    void refreshImageLibrary(false);
  };

  const handleModalUpload = async (files: File[]) => {
    const uploaded = await uploadFilesToLibrary(files);
    if (uploaded.length) {
      Toast.success(
        `已上传 ${uploaded.length} 张图片，选择后点击“插入到 Markdown”`
      );
    }
    return uploaded;
  };

  const handleDeleteLibraryImage = async (
    image: Api.ImageLibrary.ImageItem
  ) => {
    const response = await deleteImageLibraryFile(image.imageId);
    if (response.error) {
      throw new Error(errorMessage(response.error));
    }
    setImageLibrary((previous) =>
      previous.filter((item) => item.imageId !== image.imageId)
    );
    Toast.success(`已删除图片：${image.fileName}`);
  };

  const handleInsertLibraryImage = (
    image: Api.ImageLibrary.ImageItem,
    alt: string
  ) => {
    insertImagesIntoMarkdown(
      [{ image, alt }],
      savedSelectionRef.current || undefined
    );
    savedSelectionRef.current = null;
    setImageLibraryOpen(false);
    Toast.success('图片已插入 Markdown');
  };

  const handleEditorPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    const files = Array.from(clipboard.items || [])
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((file): file is File => Boolean(file));
    if (files.length) {
      event.preventDefault();
      const selection = currentSelection();
      void uploadAndInsertImages(files, selection);
      return;
    }

    const html = clipboard.getData('text/html');
    if (!html || !/<img/i.test(html)) return;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const dataUrls = Array.from(doc.querySelectorAll('img'))
      .map((image) => image.getAttribute('src') || '')
      .filter((src) => src.startsWith('data:image/'));
    if (!dataUrls.length) return;
    event.preventDefault();
    const selection = currentSelection();
    void (async () => {
      try {
        const filesFromData = await Promise.all(
          dataUrls.map((src, index) => dataUrlToImageFile(src, index))
        );
        await uploadAndInsertImages(filesFromData, selection);
      } catch (error) {
        Toast.error(`粘贴图片失败：${errorMessage(error)}`);
      }
    })();
  };

  const handleEditorDrop = (event: React.DragEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.dataTransfer.files || []).filter((file) =>
      file.type.startsWith('image/')
    );
    if (!files.length) return;
    event.preventDefault();
    const selection = currentSelection();
    void uploadAndInsertImages(files, selection);
  };

  const insertSplitDivider = () => {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? markdownRef.current.length;
    const end = textarea?.selectionEnd ?? start;
    const currentMarkdown = markdownRef.current;
    const before = currentMarkdown.slice(0, start).replace(/\s+$/, '');
    const after = currentMarkdown.slice(end).replace(/^\s+/, '');
    const prefix = before ? '\n\n' : '';
    const suffix = after ? '\n\n' : '';
    const insertion = `${prefix}---${suffix}`;
    const next = `${before}${insertion}${after}`;
    const caret = before.length + prefix.length + 3;
    markdownRef.current = next;
    setMarkdown(next);
    updateSetting('splitMode', 'divider');
    window.requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(caret, caret);
    });
  };

  const exportImage = async (type: 'PNG' | 'JPG' | 'SVG') => {
    if (!requireLogin('导出图片')) return;
    const cards = cardRefs.current
      .slice(0, pages.length)
      .filter((card): card is HTMLDivElement => Boolean(card));
    if (!cards.length) return;
    setExporting(true);
    try {
      // 等待主题与尺寸过渡结束，避免恰好点击导出时截到中间帧。
      await waitForMotion();
      await nextFrame();
      const baseName = imageFileName(markdown);
      if (cards.length === 1) {
        await waitForCardImages(cards[0]);
        const rendered = await renderCardDataUrl(
          cards[0],
          type,
          activeTheme.background
        );
        downloadDataUrl(rendered.dataUrl, `${baseName}.${type.toLowerCase()}`);
        Toast.success(
          type === 'SVG'
            ? 'SVG 无损矢量图已导出，可无限放大'
            : `${type} 超清图片已导出（${rendered.pixelRatio}×）${
                rendered.pixelRatio < 4
                  ? '；当前为单张超长图，受浏览器画布限制，建议改用 SVG 或自动拆分'
                  : ''
              }`
        );
        return;
      }
      const entries: Record<string, Uint8Array> = {};
      let lowestRatio = EXPORT_MAX_PIXEL_RATIO;
      for (let index = 0; index < cards.length; index += 1) {
        await waitForCardImages(cards[index]);
        const rendered = await renderCardDataUrl(
          cards[index],
          type,
          activeTheme.background
        );
        lowestRatio = Math.min(lowestRatio, rendered.pixelRatio);
        entries[
          `${baseName}_${String(index + 1).padStart(2, '0')}.${type.toLowerCase()}`
        ] = await dataUrlToBytes(rendered.dataUrl);
      }
      const { zipSync } = await import('fflate');
      const archive = zipSync(entries, { level: type === 'SVG' ? 6 : 0 });
      downloadBlob(
        new Blob([archive as BlobPart], { type: 'application/zip' }),
        `${baseName}_${cards.length}张_${type}.zip`
      );
      Toast.success(
        type === 'SVG'
          ? `已导出 ${cards.length} 张无损 SVG 矢量图（ZIP）`
          : `已导出 ${cards.length} 张 ${type} 超清图片（ZIP）${
              lowestRatio < 4 ? '；部分超长页已按安全上限输出' : ''
            }`
      );
    } catch (error) {
      Toast.error(`导出失败：${errorMessage(error)}`);
    } finally {
      setExporting(false);
    }
  };

  const copyImage = async () => {
    if (!requireLogin('导出图片')) return;
    const firstCard = cardRefs.current[0];
    if (!firstCard) return;
    setExporting(true);
    try {
      await waitForMotion();
      await nextFrame();
      await waitForCardImages(firstCard);
      const withinRasterLimit =
        firstCard.scrollWidth <= EXPORT_MAX_CANVAS_SIDE &&
        firstCard.scrollHeight <= EXPORT_MAX_CANVAS_SIDE;
      const copyRatio = withinRasterLimit
        ? Math.min(4, getUltraPixelRatio(firstCard.scrollWidth, firstCard.scrollHeight))
        : 1;
      const blob = await toBlob(firstCard, {
        pixelRatio: copyRatio,
        skipAutoScale: withinRasterLimit,
        cacheBust: true,
        backgroundColor: activeTheme.background,
        width: firstCard.scrollWidth,
        height: firstCard.scrollHeight,
        filter: (node: HTMLElement) => !node.classList?.contains('no-export'),
      });
      if (!blob) throw new Error('无法生成图片');
      if (!navigator.clipboard || !window.ClipboardItem) {
        throw new Error('当前浏览器不支持复制图片');
      }
      await navigator.clipboard.write([
        new window.ClipboardItem({ [blob.type]: blob }),
      ]);
      Toast.success(
        pages.length > 1
          ? '已复制第 1 张图片；全部图片可导出为 ZIP'
          : '图片已复制，可直接粘贴'
      );
    } catch (error) {
      Toast.error(`复制失败：${errorMessage(error)}`);
    } finally {
      setExporting(false);
    }
  };

  const exportMarkdown = () => {
    if (!requireLogin('导出 Markdown')) return;
    downloadFile(
      `${imageFileName(markdown)}.md`,
      markdown,
      'text/markdown;charset=utf-8'
    );
  };

  const toggleFullscreen = () => {
    const params = new URLSearchParams(location.search);
    if (isFullscreen) params.delete('fullscreen');
    else params.set('fullscreen', '1');
    const search = params.toString();
    navigate(
      {
        pathname: location.pathname,
        search: search ? `?${search}` : '',
      },
      { replace: true }
    );
  };

  const visiblePages = pages.length ? pages : [EMPTY_PREVIEW_HTML];

  return (
    <div className="md-image-workspace">
      <header className="md-image-topbar">
        <div className="md-image-heading">
          <span className="md-image-eyebrow">MARKDOWN TO IMAGE</span>
          <h1>Markdown 转图片</h1>
        </div>
        <div className="md-image-status">
          <span className="md-image-status__dot" />
          <span>自动保存</span>
          <Tag size="small">{wordCount} 字符</Tag>
          <Tag color="blue" size="small">{activeTheme.name}</Tag>
          <Tag color={visiblePages.length > 1 ? 'orange' : 'green'} size="small">
            {visiblePages.length > 1
              ? `${visiblePages.length} 张图片`
              : '单张图片'}
          </Tag>
        </div>
        <div className="md-image-topbar__actions">
          <Button icon={<IconRefresh />} onClick={() => setMarkdown(SAMPLE_MARKDOWN)}>
            示例
          </Button>
          <Button theme="borderless" onClick={toggleFullscreen}>
            {isFullscreen ? <IconMinimize /> : <IconMaximize />}
            {isFullscreen ? '退出全屏' : '全屏'}
          </Button>
          <Button
            className="md-image-mobile-settings"
            theme="borderless"
            onClick={() => setSettingsOpen((current) => !current)}
          >
            设置
          </Button>
          <Button icon={<IconCopy />} loading={exporting} onClick={copyImage}>
            {visiblePages.length > 1 ? '复制第 1 张' : '复制图片'}
          </Button>
          <Dropdown
            trigger="click"
            position="bottomRight"
            render={
              <Dropdown.Menu>
                <Dropdown.Item onClick={() => exportImage('SVG')}>
                  {visiblePages.length > 1
                    ? `导出全部 SVG（ZIP，${visiblePages.length} 张，无损矢量）`
                    : '导出 SVG（无损矢量，无限放大）'}
                </Dropdown.Item>
                <Dropdown.Item onClick={() => exportImage('PNG')}>
                  {visiblePages.length > 1
                    ? `导出全部 PNG（ZIP，${visiblePages.length} 张，最高 6× 超清）`
                    : '导出 PNG（最高 6× 超清）'}
                </Dropdown.Item>
                <Dropdown.Item onClick={() => exportImage('JPG')}>
                  {visiblePages.length > 1
                    ? `导出全部 JPG（ZIP，${visiblePages.length} 张，最高质量）`
                    : '导出 JPG（最高质量超清）'}
                </Dropdown.Item>
                <Dropdown.Divider />
                <Dropdown.Item onClick={exportMarkdown}>
                  导出 Markdown
                </Dropdown.Item>
              </Dropdown.Menu>
            }
          >
            <Button
              type="primary"
              icon={<IconDownload />}
              loading={exporting}
              title="SVG 无限放大；PNG / JPG 最高 6× 超清输出"
            >
              超清导出
            </Button>
          </Dropdown>
        </div>
      </header>

      <div className="md-image-body">
        <section className="md-image-editor">
          <div className="md-image-panel-head">
            <div>
              <strong>Markdown 编辑</strong>
              <Text type="tertiary" size="small">
                {authed
                  ? '支持 GFM、公式、图片与 Mermaid；粘贴图片会自动上传'
                  : '支持 GFM、公式、图片与 Mermaid；游客可编辑预览，AI 与导出需登录'}
              </Text>
            </div>
            <div className="md-image-panel-actions">
              <Button
                size="small"
                theme="borderless"
                icon={<IconImage />}
                loading={imageUploading && !imageLibraryOpen}
                onClick={openImageLibrary}
              >
                插入图片
              </Button>
              <MarkdownAIAssistant
                target="image"
                markdown={markdown}
                onApply={setMarkdown}
              />
              <Dropdown
                trigger="click"
                position="bottomRight"
                render={
                  <Dropdown.Menu>
                    {TEMPLATES.map((template) => (
                      <Dropdown.Item
                        key={template.key}
                        onClick={() => setMarkdown(template.content)}
                      >
                        {template.label}
                      </Dropdown.Item>
                    ))}
                  </Dropdown.Menu>
                }
              >
                <Button size="small" theme="borderless">
                  模板
                </Button>
              </Dropdown>
              <Button
                size="small"
                theme="borderless"
                icon={<IconUpload />}
                onClick={() => importRef.current?.click()}
              >
                导入
              </Button>
              <Button
                size="small"
                theme="borderless"
                type="danger"
                onClick={() => setMarkdown('')}
              >
                清空
              </Button>
            </div>
          </div>
          <textarea
            ref={textareaRef}
            value={markdown}
            onChange={(event) => {
              markdownRef.current = event.target.value;
              setMarkdown(event.target.value);
            }}
            onPaste={handleEditorPaste}
            onDrop={handleEditorDrop}
            onDragOver={(event) => {
              if (Array.from(event.dataTransfer.types || []).includes('Files')) {
                event.preventDefault();
              }
            }}
            spellCheck={false}
            placeholder="在这里输入 Markdown，可直接粘贴或拖入图片..."
          />
          <input
            ref={importRef}
            hidden
            type="file"
            accept=".md,.markdown,.txt,text/markdown,text/plain"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (file) {
                try {
                  setMarkdown(await file.text());
                  Toast.success('Markdown 已导入');
                } catch (error) {
                  Toast.error(errorMessage(error));
                }
              }
              event.target.value = '';
            }}
          />
        </section>

        <section className="md-image-preview">
          <div className="md-image-panel-head md-image-preview__head">
            <div>
              <strong>实时预览</strong>
              <Text type="tertiary" size="small">
                {settings.width}px 画布 · {visiblePages.length} 张图片
              </Text>
            </div>
            <Tag color="green" size="small">
              {rendering ? '渲染中' : '已同步'}
            </Tag>
          </div>
          <div className="md-image-stage">
            <Spin spinning={rendering}>
              <div className="md-image-sheets">
                {visiblePages.map((pageHtml, index) => (
                  <div key={index} className="md-image-sheet">
                    {visiblePages.length > 1 ? (
                      <div
                        className="md-image-sheet__meta no-export"
                        style={{ width: settings.width }}
                      >
                        <strong>
                          第 {index + 1} / {visiblePages.length} 张
                        </strong>
                        <span>
                          {settings.splitMode === 'divider'
                            ? '分割线拆分'
                            : settings.splitMode === 'auto'
                              ? `自动拆分 · 上限 ${settings.autoHeight}px`
                              : '多图拆分'}
                        </span>
                      </div>
                    ) : null}
                    <div
                      ref={(node) => {
                        cardRefs.current[index] = node;
                      }}
                      className={[
                        'md-image-card',
                        `md-image-theme--${settings.theme}`,
                        `md-image-pattern--${settings.pattern}`,
                        settings.showBorder ? 'has-border' : '',
                      ].join(' ')}
                      style={{
                        width: settings.width,
                        padding: settings.padding,
                        borderRadius: settings.radius,
                        fontSize: settings.fontSize,
                      }}
                    >
                      <article
                        className="md-image-markdown"
                        dangerouslySetInnerHTML={{ __html: pageHtml }}
                      />
                      {settings.showFooter ? (
                        <footer className="md-image-footer">
                          <span>鱼梦工具</span>
                          <span>
                            {visiblePages.length > 1
                              ? `${index + 1} / ${visiblePages.length} · Markdown to Image`
                              : 'Markdown to Image'}
                          </span>
                        </footer>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </Spin>
          </div>
        </section>

        <aside
          className={[
            'md-image-settings',
            settingsOpen ? 'is-open' : '',
          ].join(' ')}
        >
          <div className="md-image-settings__head">
            <div>
              <span className="md-image-eyebrow">APPEARANCE</span>
              <strong>视觉设计</strong>
            </div>
            <button
              type="button"
              className="md-image-settings__close"
              onClick={() => setSettingsOpen(false)}
            >
              完成
            </button>
          </div>

          <section className="md-image-setting-group">
            <span className="md-image-setting-label">图片拆分</span>
            <div className="md-image-segment md-image-segment--three">
              {(
                [
                  ['single', '单张'],
                  ['auto', '自动拆分'],
                  ['divider', '分割线'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={settings.splitMode === value ? 'is-active' : ''}
                  onClick={() => updateSetting('splitMode', value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {settings.splitMode === 'single' ? (
              <p className="md-image-split-note">
                全部内容保持为一张长图，适合需要连续阅读的场景。
              </p>
            ) : null}
            {settings.splitMode === 'auto' ? (
              <div className="md-image-split-sub">
                <span>每张最大高度</span>
                <div className="md-image-segment md-image-segment--three">
                  {AUTO_SPLIT_HEIGHTS.map((height) => (
                    <button
                      key={height}
                      type="button"
                      className={
                        settings.autoHeight === height ? 'is-active' : ''
                      }
                      onClick={() => updateSetting('autoHeight', height)}
                    >
                      {height}px
                    </button>
                  ))}
                </div>
                <p className="md-image-split-note">
                  系统按段落、列表、表格行和代码行自动分页，避免内容被硬切。
                </p>
              </div>
            ) : null}
            {settings.splitMode === 'divider' ? (
              <div className="md-image-split-sub">
                <p className="md-image-split-note">
                  在 Markdown 中把{' '}
                  <code>---</code>{' '}
                  单独写在一行作为分页线，也支持{' '}
                  <code>&lt;!-- split --&gt;</code>。
                </p>
                <button
                  type="button"
                  className="md-image-insert-divider"
                  onClick={insertSplitDivider}
                >
                  ＋ 在光标处插入分割线
                </button>
              </div>
            ) : null}
          </section>

          <section className="md-image-setting-group">
            <span className="md-image-setting-label">主题</span>
            <div className="md-image-theme-grid">
              {THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={
                    settings.theme === theme.id ? 'is-active' : ''
                  }
                  onClick={() => updateSetting('theme', theme.id)}
                  title={theme.description}
                >
                  <span
                    className="md-image-theme-swatch"
                    style={{ background: theme.background }}
                  >
                    <i style={{ background: theme.accent }} />
                    <b style={{ background: theme.foreground }} />
                  </span>
                  <span>{theme.name}</span>
                </button>
              ))}
              <div className="md-image-theme-series">
                <span>粉色系列</span>
                <small>PINK SERIES</small>
              </div>
              {PINK_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  type="button"
                  className={
                    settings.theme === theme.id ? 'is-active' : ''
                  }
                  onClick={() => updateSetting('theme', theme.id)}
                  title={theme.description}
                >
                  <span
                    className="md-image-theme-swatch"
                    style={{ background: theme.background }}
                  >
                    <i style={{ background: theme.accent }} />
                    <b style={{ background: theme.foreground }} />
                  </span>
                  <span>{theme.name}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="md-image-setting-group">
            <span className="md-image-setting-label">画布宽度</span>
            <div className="md-image-segment">
              {[360, 420, 520].map((width) => (
                <button
                  key={width}
                  type="button"
                  className={settings.width === width ? 'is-active' : ''}
                  onClick={() => updateSetting('width', width)}
                >
                  {width}
                </button>
              ))}
            </div>
          </section>

          <section className="md-image-setting-group">
            <span className="md-image-setting-label">内边距</span>
            <div className="md-image-segment">
              {[24, 32, 40, 48].map((padding) => (
                <button
                  key={padding}
                  type="button"
                  className={settings.padding === padding ? 'is-active' : ''}
                  onClick={() => updateSetting('padding', padding)}
                >
                  {padding}
                </button>
              ))}
            </div>
          </section>

          <section className="md-image-setting-group">
            <span className="md-image-setting-label">圆角</span>
            <div className="md-image-segment">
              {[0, 12, 22, 32].map((radius) => (
                <button
                  key={radius}
                  type="button"
                  className={settings.radius === radius ? 'is-active' : ''}
                  onClick={() => updateSetting('radius', radius)}
                >
                  {radius}
                </button>
              ))}
            </div>
          </section>

          <section className="md-image-setting-group">
            <span className="md-image-setting-label">背景纹理</span>
            <div className="md-image-pattern-list">
              {(
                [
                  ['none', '纯色'],
                  ['dots', '点阵'],
                  ['grid', '网格'],
                  ['aurora', '光晕'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={settings.pattern === value ? 'is-active' : ''}
                  onClick={() => updateSetting('pattern', value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className="md-image-setting-group">
            <span className="md-image-setting-label">字体大小</span>
            <Input
              type="number"
              value={String(settings.fontSize)}
              min={12}
              max={22}
              onChange={(value) =>
                updateSetting(
                  'fontSize',
                  Math.min(22, Math.max(12, Number(value) || 15))
                )
              }
            />
          </section>

          <section className="md-image-setting-group md-image-checkboxes">
            <Checkbox
              checked={settings.showBorder}
              onChange={(event) =>
                updateSetting('showBorder', Boolean(event.target.checked))
              }
            >
              显示卡片边框
            </Checkbox>
            <Checkbox
              checked={settings.showFooter}
              onChange={(event) =>
                updateSetting('showFooter', Boolean(event.target.checked))
              }
            >
              显示品牌页脚
            </Checkbox>
          </section>
        </aside>
      </div>

      <ImageLibraryModal
        visible={imageLibraryOpen}
        images={imageLibrary}
        loading={imageLibraryLoading}
        uploading={imageUploading}
        onClose={() => setImageLibraryOpen(false)}
        onRefresh={() => void refreshImageLibrary(false)}
        onUpload={handleModalUpload}
        onDelete={handleDeleteLibraryImage}
        onInsert={handleInsertLibraryImage}
      />
    </div>
  );
};

async function processMarkdown(content: string) {
  if (!content.trim()) return '';
  const processed = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkRehype)
    .use(rehypeHighlight)
    .use(rehypeKatex)
    .use(rehypeStringify)
    .process(content);
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(processed), 'text/html');
  doc.querySelectorAll('pre code.language-mermaid').forEach((codeBlock) => {
    const container = doc.createElement('div');
    container.className = 'mermaid';
    container.textContent = codeBlock.textContent || '';
    codeBlock.parentElement?.replaceWith(container);
  });
  enhanceMarkdownImages(doc);
  return DOMPurify.sanitize(doc.body.innerHTML);
}

async function renderMermaidDiagrams() {
  const containers = Array.from(
    document.querySelectorAll<HTMLElement>(
      '.md-image-card .mermaid:not([data-processed])'
    )
  );
  if (containers.length === 0) return;
  const { default: mermaid } = await import('mermaid');
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    fontFamily: 'Inter, "PingFang SC", sans-serif',
    themeVariables: {
      primaryColor: '#eef4ff',
      primaryTextColor: '#1e293b',
      primaryBorderColor: '#bfdbfe',
      lineColor: '#64748b',
      secondaryColor: '#f1f5f9',
      tertiaryColor: '#ffffff',
    },
  });
  try {
    await mermaid.run({ nodes: containers });
  } catch {
    // Invalid diagrams remain visible as code-like text.
  }
}

async function buildPreviewPages(
  markdown: string,
  settings: MarkdownImageSettings
): Promise<string[]> {
  if (!markdown.trim()) return [EMPTY_PREVIEW_HTML];
  if (settings.splitMode === 'divider') {
    const segments = splitMarkdownByDivider(markdown);
    const rendered = await Promise.all(
      segments.map(async (segment) =>
        prepareHtmlImages(await processMarkdown(segment))
      )
    );
    const pages = rendered.map((item) => item.trim()).filter(Boolean);
    return pages.length ? pages : [EMPTY_PREVIEW_HTML];
  }
  const fullHtml = await prepareHtmlImages(await processMarkdown(markdown));
  if (!fullHtml.trim()) return [EMPTY_PREVIEW_HTML];
  if (settings.splitMode === 'single') return [fullHtml];
  return paginateHtml(fullHtml, settings);
}

async function prepareHtmlImages(html: string): Promise<string> {
  if (!/<img/i.test(html)) return html;
  const parser = new DOMParser();
  const doc = parser.parseFromString(
    `<!DOCTYPE html><html><body>${html}</body></html>`,
    'text/html'
  );
  const images = Array.from(doc.querySelectorAll('img'));
  await Promise.all(
    images.map(async (image) => {
      const src = image.getAttribute('src') || '';
      if (src) {
        const size = await loadImageNaturalSize(src);
        if (size) {
          image.setAttribute('width', String(size.width));
          image.setAttribute('height', String(size.height));
        }
      }
      image.setAttribute('loading', 'eager');
      image.setAttribute('decoding', 'sync');
    })
  );
  return doc.body.innerHTML;
}

function loadImageNaturalSize(
  src: string
): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      resolve({
        width: image.naturalWidth || image.width,
        height: image.naturalHeight || image.height,
      });
    };
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function splitMarkdownByDivider(markdown: string): string[] {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const segments: string[] = [];
  let current: string[] = [];
  let fence: { char: string; length: number } | null = null;

  for (const line of lines) {
    const fenceMatch = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const rest = fenceMatch[2] || '';
      if (!fence) {
        if (marker[0] !== '`' || !rest.includes('`')) {
          fence = { char: marker[0], length: marker.length };
        }
      } else if (
        marker[0] === fence.char &&
        marker.length >= fence.length &&
        rest.trim() === ''
      ) {
        fence = null;
      }
    }
    const isDivider =
      !fence &&
      (/^ {0,3}-{3,}\s*$/.test(line) ||
        /^ {0,3}<!--\s*(?:split|pagebreak)\s*-->\s*$/i.test(line));
    if (isDivider) {
      segments.push(current.join('\n').trim());
      current = [];
    } else {
      current.push(line);
    }
  }
  segments.push(current.join('\n').trim());
  const nonEmpty = segments.filter(Boolean);
  return nonEmpty.length ? nonEmpty : [''];
}

function createMeasureCard(settings: MarkdownImageSettings) {
  const card = document.createElement('div');
  card.className = [
    'md-image-card',
    settings.showBorder ? 'has-border' : '',
  ].join(' ');
  card.style.position = 'fixed';
  card.style.left = '-100000px';
  card.style.top = '0';
  card.style.zIndex = '-1';
  card.style.visibility = 'hidden';
  card.style.pointerEvents = 'none';
  card.style.transition = 'none';
  card.style.width = `${settings.width}px`;
  card.style.padding = `${settings.padding}px`;
  card.style.fontSize = `${settings.fontSize}px`;
  card.style.borderRadius = '0px';
  const article = document.createElement('article');
  article.className = 'md-image-markdown';
  card.appendChild(article);
  if (settings.showFooter) {
    const footer = document.createElement('footer');
    footer.className = 'md-image-footer';
    const brand = document.createElement('span');
    brand.textContent = '鱼梦工具';
    const label = document.createElement('span');
    label.textContent = 'Markdown to Image';
    footer.append(brand, label);
    card.appendChild(footer);
  }
  document.body.appendChild(card);
  return { card, article };
}

function paginateHtml(
  html: string,
  settings: MarkdownImageSettings
): string[] {
  const parsed = new DOMParser().parseFromString(
    `<!DOCTYPE html><html><body>${html}</body></html>`,
    'text/html'
  );
  const sourceNodes = Array.from(parsed.body.children)
    .filter((node): node is HTMLElement => node instanceof HTMLElement)
    .map((node) => node.cloneNode(true) as HTMLElement);
  if (!sourceNodes.length) return [EMPTY_PREVIEW_HTML];

  const main = createMeasureCard(settings);
  const probe = createMeasureCard(settings);
  const emptyCardHeight = probe.card.offsetHeight;
  const maxHeight = settings.autoHeight;
  const pages: string[] = [];
  let current: HTMLElement[] = [];

  const fitsAppend = (node: HTMLElement) => {
    const clone = node.cloneNode(true) as HTMLElement;
    main.article.appendChild(clone);
    const fits = main.card.offsetHeight <= maxHeight + 0.5;
    if (!fits) main.article.removeChild(clone);
    return fits;
  };

  const resetCurrent = (nodes: HTMLElement[] = []) => {
    current = [...nodes];
    main.article.replaceChildren(
      ...nodes.map((node) => node.cloneNode(true))
    );
  };

  const serializeCurrent = () =>
    current.map((node) => node.outerHTML).join('');

  const pushCurrent = (carryTrailingHeadings: boolean) => {
    const carried: HTMLElement[] = [];
    if (carryTrailingHeadings) {
      while (
        current.length > 0 &&
        /^H[1-4]$/.test(current[current.length - 1].tagName)
      ) {
        const heading = current.pop();
        if (!heading) break;
        const lastElement = main.article.lastElementChild;
        if (lastElement) main.article.removeChild(lastElement);
        carried.unshift(heading);
      }
    }
    if (current.length > 0) pages.push(serializeCurrent());
    resetCurrent(carried);
  };

  const measureStandalone = (node: HTMLElement) => {
    probe.article.replaceChildren(node.cloneNode(true));
    return probe.card.offsetHeight;
  };

  try {
    for (const sourceNode of sourceNodes) {
      const node = sourceNode.cloneNode(true) as HTMLElement;
      if (fitsAppend(node)) {
        current.push(node);
        continue;
      }
      if (current.length > 0) {
        pushCurrent(true);
        if (fitsAppend(node)) {
          current.push(node);
          continue;
        }
      }

      let splitLimit = maxHeight;
      if (current.length > 0) {
        const headingContribution = Math.max(
          0,
          main.card.offsetHeight - emptyCardHeight
        );
        // 给标题和正文之间的间距留出余量，避免出现只有标题的空白页。
        splitLimit = Math.max(180, maxHeight - headingContribution - 28);
      }
      const pieces = splitOversizedNode(
        node,
        splitLimit,
        measureStandalone
      );
      for (const piece of pieces) {
        if (fitsAppend(piece)) {
          current.push(piece);
          continue;
        }
        if (current.length > 0) {
          pushCurrent(true);
          if (fitsAppend(piece)) {
            current.push(piece);
            continue;
          }
          if (current.length > 0) {
            pushCurrent(false);
            if (fitsAppend(piece)) {
              current.push(piece);
              continue;
            }
          }
        }
        pages.push(piece.outerHTML);
        resetCurrent();
      }
    }
    if (current.length > 0) pages.push(serializeCurrent());
  } finally {
    main.card.remove();
    probe.card.remove();
  }
  return pages.length ? pages : [html];
}

function splitOversizedNode(
  node: HTMLElement,
  maxHeight: number,
  measure: (node: HTMLElement) => number
): HTMLElement[] {
  if (node.tagName === 'TABLE') {
    return splitTable(node as HTMLTableElement, maxHeight, measure);
  }
  if (node.tagName === 'UL' || node.tagName === 'OL') {
    return splitList(node, maxHeight, measure);
  }
  if (node.tagName === 'PRE') {
    return splitPre(node, maxHeight, measure);
  }
  if (
    node.classList.contains('mermaid') ||
    node.classList.contains('md-image-figure') ||
    node.tagName === 'FIGURE' ||
    /^H[1-6]$/.test(node.tagName)
  ) {
    return [node];
  }
  if (['P', 'BLOCKQUOTE', 'DIV'].includes(node.tagName)) {
    return splitInlineElement(node, maxHeight, measure);
  }
  return [node];
}

function splitTable(
  table: HTMLTableElement,
  maxHeight: number,
  measure: (node: HTMLElement) => number
): HTMLElement[] {
  const rows = Array.from(table.querySelectorAll('tr')).filter(
    (row) => !row.closest('thead') && !row.closest('tfoot')
  );
  if (!rows.length) return [table];
  const caption = table.caption?.cloneNode(true) || null;
  const colgroups = Array.from(table.children)
    .filter((child) => child.tagName === 'COLGROUP')
    .map((child) => child.cloneNode(true));
  const head = table.tHead?.cloneNode(true) || null;
  const foot = table.tFoot?.cloneNode(true) || null;

  const makeTable = (selected: HTMLTableRowElement[]) => {
    const clone = table.cloneNode(false) as HTMLTableElement;
    if (caption) clone.appendChild(caption.cloneNode(true));
    colgroups.forEach((group) => clone.appendChild(group.cloneNode(true)));
    if (head) clone.appendChild(head.cloneNode(true));
    const body = document.createElement('tbody');
    selected.forEach((row) => body.appendChild(row.cloneNode(true)));
    clone.appendChild(body);
    return clone;
  };

  const chunks: HTMLElement[] = [];
  let current: HTMLTableRowElement[] = [];
  for (const row of rows) {
    const candidate = makeTable([...current, row]);
    if (measure(candidate) <= maxHeight) {
      current.push(row);
      continue;
    }
    if (current.length > 0) {
      chunks.push(makeTable(current));
      current = [];
    }
    const single = makeTable([row]);
    if (measure(single) <= maxHeight) current.push(row);
    else chunks.push(single);
  }
  if (current.length > 0) chunks.push(makeTable(current));
  if (foot && chunks.length > 0) {
    const withFoot = chunks[chunks.length - 1].cloneNode(true) as HTMLElement;
    withFoot.appendChild(foot);
    if (measure(withFoot) <= maxHeight) chunks[chunks.length - 1] = withFoot;
  }
  return chunks.length ? chunks : [table];
}

function splitList(
  list: HTMLElement,
  maxHeight: number,
  measure: (node: HTMLElement) => number
): HTMLElement[] {
  const items = Array.from(list.children).filter(
    (child): child is HTMLElement => child.tagName === 'LI'
  );
  if (!items.length) return [list];
  const makeList = (selected: HTMLElement[]) => {
    const clone = list.cloneNode(false) as HTMLElement;
    selected.forEach((item) => clone.appendChild(item.cloneNode(true)));
    return clone;
  };
  const chunks: HTMLElement[] = [];
  let current: HTMLElement[] = [];
  for (const item of items) {
    const candidate = makeList([...current, item]);
    if (measure(candidate) <= maxHeight) {
      current.push(item);
      continue;
    }
    if (current.length > 0) {
      chunks.push(makeList(current));
      current = [];
    }
    const singleList = makeList([item]);
    if (measure(singleList) <= maxHeight) {
      current.push(item);
      continue;
    }
    const splitItems = splitInlineElement(
      item,
      maxHeight,
      measure,
      (liClone) => {
        const wrapper = list.cloneNode(false) as HTMLElement;
        wrapper.appendChild(liClone);
        return wrapper;
      }
    );
    if (splitItems.length > 1) chunks.push(...splitItems);
    else chunks.push(singleList);
  }
  if (current.length > 0) chunks.push(makeList(current));
  return chunks.length ? chunks : [list];
}

function splitPre(
  pre: HTMLElement,
  maxHeight: number,
  measure: (node: HTMLElement) => number
): HTMLElement[] {
  const code = pre.querySelector('code') as HTMLElement | null;
  const text = (code?.textContent ?? pre.textContent ?? '').replace(
    /\r\n?/g,
    '\n'
  );
  const lines = text.split('\n');
  if (lines.length <= 1) return [pre];
  const makePart = (from: number, to: number) => {
    const preClone = pre.cloneNode(false) as HTMLElement;
    const codeClone = code
      ? (code.cloneNode(false) as HTMLElement)
      : document.createElement('code');
    codeClone.textContent = lines.slice(from, to).join('\n');
    preClone.appendChild(codeClone);
    return preClone;
  };
  const chunks: HTMLElement[] = [];
  let start = 0;
  while (start < lines.length) {
    if (measure(makePart(start, lines.length)) <= maxHeight) {
      chunks.push(makePart(start, lines.length));
      break;
    }
    let low = start + 1;
    let high = lines.length;
    let best = start + 1;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (measure(makePart(start, mid)) <= maxHeight) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    chunks.push(makePart(start, best));
    start = best;
  }
  return chunks.length ? chunks : [pre];
}

interface TextSlot {
  node: Text;
  start: number;
  end: number;
}

function splitInlineElement(
  element: HTMLElement,
  maxHeight: number,
  measure: (node: HTMLElement) => number,
  wrapPiece?: (clone: HTMLElement) => HTMLElement
): HTMLElement[] {
  if (measure(element) <= maxHeight) return [element];
  const slots: TextSlot[] = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let cursor = 0;
  let walkerNode = walker.nextNode();
  while (walkerNode) {
    const textNode = walkerNode as Text;
    if (textNode.data.length > 0) {
      slots.push({
        node: textNode,
        start: cursor,
        end: cursor + textNode.data.length,
      });
      cursor += textNode.data.length;
    }
    walkerNode = walker.nextNode();
  }
  if (!slots.length || cursor < 2) return [element];
  const total = cursor;

  const locate = (offset: number) => {
    if (offset <= 0) return { node: slots[0].node, offset: 0 };
    for (const slot of slots) {
      if (offset <= slot.end) {
        return {
          node: slot.node,
          offset: Math.max(0, Math.min(slot.node.length, offset - slot.start)),
        };
      }
    }
    const last = slots[slots.length - 1];
    return { node: last.node, offset: last.node.length };
  };

  const slice = (start: number, end: number) => {
    const startPos = locate(start);
    const endPos = locate(end);
    const range = document.createRange();
    range.setStart(startPos.node, startPos.offset);
    range.setEnd(endPos.node, endPos.offset);
    const wrapper = element.cloneNode(false) as HTMLElement;
    wrapper.appendChild(range.cloneContents());
    return wrapPiece ? wrapPiece(wrapper) : wrapper;
  };

  const oneChar = slice(0, 1);
  if (measure(oneChar) > maxHeight) return [element];

  const chunks: HTMLElement[] = [];
  let start = 0;
  let guard = 0;
  while (start < total && guard < 240) {
    guard += 1;
    const remaining = slice(start, total);
    if (measure(remaining) <= maxHeight) {
      chunks.push(remaining);
      break;
    }
    let low = start + 1;
    let high = total;
    let best = start + 1;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (measure(slice(start, mid)) <= maxHeight) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    chunks.push(slice(start, best));
    start = best;
  }
  return chunks.length > 1 ? chunks : [element];
}

function loadMarkdownImageState(): MarkdownImageState {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) {
      return {
        version: 1,
        markdown: SAMPLE_MARKDOWN,
        settings: DEFAULT_SETTINGS,
      };
    }
    const parsed = JSON.parse(raw) as Partial<MarkdownImageState>;
    const theme = ALL_THEMES.some((item) => item.id === parsed.settings?.theme)
      ? parsed.settings!.theme!
      : 'minimal';
    const splitMode: SplitMode = ['single', 'auto', 'divider'].includes(
      String(parsed.settings?.splitMode || '')
    )
      ? (parsed.settings?.splitMode as SplitMode)
      : DEFAULT_SETTINGS.splitMode;
    const autoHeight = (AUTO_SPLIT_HEIGHTS as readonly number[]).includes(
      Number(parsed.settings?.autoHeight)
    )
      ? Number(parsed.settings?.autoHeight)
      : DEFAULT_SETTINGS.autoHeight;
    return {
      version: 1,
      markdown:
        typeof parsed.markdown === 'string'
          ? parsed.markdown
          : SAMPLE_MARKDOWN,
      settings: {
        ...DEFAULT_SETTINGS,
        ...parsed.settings,
        theme,
        splitMode,
        autoHeight,
      },
    };
  } catch {
    return {
      version: 1,
      markdown: SAMPLE_MARKDOWN,
      settings: DEFAULT_SETTINGS,
    };
  }
}

function saveMarkdownImageState(state: MarkdownImageState) {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(state));
  } catch {
    // Keep editing available if browser storage is unavailable.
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

function countText(markdown: string) {
  return markdown.replace(/\s+/g, '').length;
}

function imageFileName(markdown: string) {
  const title = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() || 'markdown-image';
  return title.replace(/[\\/:*?"<>|]/g, '-').slice(0, 60);
}

function downloadFile(name: string, content: string, type: string) {
  downloadBlob(new Blob([content], { type }), name);
}

function downloadDataUrl(dataUrl: string, name: string) {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = name;
  anchor.click();
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function renderCardDataUrl(
  card: HTMLDivElement,
  type: 'PNG' | 'JPG' | 'SVG',
  background: string
) {
  const width = Math.max(1, card.scrollWidth);
  const height = Math.max(1, card.scrollHeight);
  if (
    type !== 'SVG' &&
    (width > EXPORT_MAX_CANVAS_SIDE || height > EXPORT_MAX_CANVAS_SIDE)
  ) {
    throw new Error(
      '当前单张图片超过浏览器超清栅格导出上限，请改用自动拆分，或选择无损 SVG 导出'
    );
  }
  const pixelRatio =
    type === 'SVG' ? 1 : getUltraPixelRatio(width, height);
  const options = {
    pixelRatio,
    skipAutoScale: true,
    cacheBust: true,
    backgroundColor: background,
    width,
    height,
    filter: (node: HTMLElement) =>
      !node.classList?.contains('no-export'),
  };
  if (type === 'PNG') {
    return { dataUrl: await toPng(card, options), pixelRatio };
  }
  if (type === 'JPG') {
    return {
      dataUrl: await toJpeg(card, {
        ...options,
        quality: 1,
        backgroundColor: background,
      }),
      pixelRatio,
    };
  }
  return { dataUrl: await toSvg(card, options), pixelRatio };
}

function getUltraPixelRatio(width: number, height: number) {
  const largestSide = Math.max(width, height);
  const area = Math.max(1, width * height);
  const bySide = EXPORT_MAX_CANVAS_SIDE / Math.max(1, largestSide);
  const byArea = Math.sqrt(EXPORT_MAX_CANVAS_PIXELS / area);
  const ratio = Math.min(EXPORT_MAX_PIXEL_RATIO, bySide, byArea);
  return Math.max(1, Math.floor(ratio * 100) / 100);
}

async function dataUrlToBytes(dataUrl: string) {
  const response = await fetch(dataUrl);
  return new Uint8Array(await response.arrayBuffer());
}

function nextFrame() {
  return new Promise<void>((resolve) =>
    requestAnimationFrame(() => resolve())
  );
}

function waitForMotion() {
  return new Promise<void>((resolve) => window.setTimeout(resolve, 220));
}

async function waitForCardImages(card: HTMLElement) {
  const images = Array.from(card.querySelectorAll('img'));
  await Promise.all(
    images.map(async (image) => {
      if (!image.complete) {
        await new Promise<void>((resolve) => {
          image.addEventListener('load', () => resolve(), { once: true });
          image.addEventListener('error', () => resolve(), { once: true });
        });
      }
      if (typeof image.decode === 'function') {
        await image.decode().catch(() => undefined);
      }
    })
  );
}

function escapeImageAlt(value: string) {
  const cleaned = value
    .replace(/[\r\n]+/g, ' ')
    .replace(/[\[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  return cleaned || 'image';
}

function imageExtensionFromType(type: string) {
  switch (type.toLowerCase().split(';')[0]) {
    case 'image/jpeg':
    case 'image/jpg':
      return 'jpg';
    case 'image/gif':
      return 'gif';
    case 'image/webp':
      return 'webp';
    case 'image/bmp':
      return 'bmp';
    default:
      return 'png';
  }
}

function normalizeImageFile(file: File, index: number) {
  const rawName = (file.name || '').trim();
  const extMatch = rawName.match(/\.([a-z0-9]{2,5})$/i);
  const inferredType = extMatch
    ? ({
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        png: 'image/png',
        gif: 'image/gif',
        webp: 'image/webp',
        bmp: 'image/bmp',
      } as Record<string, string>)[extMatch[1].toLowerCase()] || ''
    : '';
  const normalizedType = file.type.startsWith('image/')
    ? file.type
    : inferredType;
  if (rawName && extMatch && normalizedType && normalizedType === file.type) {
    return file;
  }
  const ext = imageExtensionFromType(normalizedType || file.type);
  const fileName = rawName
    ? extMatch
      ? rawName
      : `${rawName}.${ext}`
    : `pasted-${Date.now()}-${index + 1}.${ext}`;
  return new File(
    [file],
    fileName,
    {
      type: normalizedType || 'image/png',
      lastModified: file.lastModified || Date.now(),
    }
  );
}

async function dataUrlToImageFile(dataUrl: string, index: number) {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const ext = imageExtensionFromType(blob.type);
  return new File(
    [blob],
    `pasted-${Date.now()}-${index + 1}.${ext}`,
    {
      type: blob.type || 'image/png',
      lastModified: Date.now(),
    }
  );
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '操作失败';
}

export default MarkdownImagePage;
