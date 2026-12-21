import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  IconDownload,
  IconFile,
  IconMaximize,
  IconMinimize,
  IconRefresh,
  IconUpload,
} from '@douyinfe/semi-icons';
import { toCanvas, toPng } from 'html-to-image';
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

const { Text } = Typography;

type PageSizeId = 'A4' | 'A3' | 'Letter';
type DocumentThemeId =
  | 'business'
  | 'academic'
  | 'minimal'
  | 'warm'
  | 'sakura'
  | 'rose'
  | 'berry';
type ExportKind = 'word' | 'pdf';

interface PageSpec {
  id: PageSizeId;
  label: string;
  width: number;
  height: number;
  widthMm: number;
  heightMm: number;
}

interface DocumentTheme {
  id: DocumentThemeId;
  name: string;
  description: string;
  accent: string;
  background: string;
  foreground: string;
  heading: string;
  muted: string;
  border: string;
  accentSoft: string;
  tableHead: string;
  codeBackground: string;
  codeForeground: string;
  fontFamily: string;
}

interface DocumentSettings {
  pageSize: PageSizeId;
  theme: DocumentThemeId;
  margin: number;
  fontSize: number;
  lineHeight: number;
  showHeader: boolean;
  showPageNumber: boolean;
  headerText: string;
}

interface DocumentState {
  version: 1;
  markdown: string;
  settings: DocumentSettings;
}

const STORAGE_PREFIX = 'fishdream:markdown-document:v1:';

const PAGE_SPECS: Record<PageSizeId, PageSpec> = {
  A4: {
    id: 'A4',
    label: 'A4',
    width: 794,
    height: 1123,
    widthMm: 210,
    heightMm: 297,
  },
  A3: {
    id: 'A3',
    label: 'A3',
    width: 1123,
    height: 1587,
    widthMm: 297,
    heightMm: 420,
  },
  Letter: {
    id: 'Letter',
    label: 'Letter',
    width: 816,
    height: 1056,
    widthMm: 215.9,
    heightMm: 279.4,
  },
};

const DOCUMENT_THEMES: DocumentTheme[] = [
  {
    id: 'business',
    name: '商务蓝',
    description: '清晰、稳重，适合方案与汇报',
    accent: '#2563eb',
    background: '#ffffff',
    foreground: '#253247',
    heading: '#0f172a',
    muted: '#64748b',
    border: '#dce5f1',
    accentSoft: '#eff6ff',
    tableHead: '#f4f7fb',
    codeBackground: '#0f172a',
    codeForeground: '#e5edf9',
    fontFamily:
      'Inter, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
  },
  {
    id: 'academic',
    name: '学术黑',
    description: '衬线正文，适合论文与研究材料',
    accent: '#334155',
    background: '#ffffff',
    foreground: '#252525',
    heading: '#111111',
    muted: '#6b7280',
    border: '#dedede',
    accentSoft: '#f3f4f6',
    tableHead: '#f7f7f7',
    codeBackground: '#1f2937',
    codeForeground: '#f3f4f6',
    fontFamily: '"Songti SC", SimSun, "Noto Serif CJK SC", serif',
  },
  {
    id: 'minimal',
    name: '极简灰',
    description: '克制留白，适合说明与内部文档',
    accent: '#0f766e',
    background: '#ffffff',
    foreground: '#30383d',
    heading: '#111827',
    muted: '#6b7280',
    border: '#e0e5e7',
    accentSoft: '#f0fdfa',
    tableHead: '#f6f8f8',
    codeBackground: '#17211f',
    codeForeground: '#e7f5f2',
    fontFamily:
      'Inter, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
  },
  {
    id: 'warm',
    name: '暖色报告',
    description: '温和醒目，适合复盘与品牌文档',
    accent: '#b45309',
    background: '#fffdf9',
    foreground: '#44362d',
    heading: '#2f241e',
    muted: '#806f62',
    border: '#eadfd1',
    accentSoft: '#fff4e5',
    tableHead: '#fbf5ec',
    codeBackground: '#35291f',
    codeForeground: '#fff2df',
    fontFamily:
      'Inter, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
  },
];

const PINK_DOCUMENT_THEMES: DocumentTheme[] = [
  {
    id: 'sakura',
    name: '樱花粉',
    description: '轻盈柔粉，适合活动方案与生活类内容',
    accent: '#e85d8f',
    background: '#fff7fa',
    foreground: '#4b2837',
    heading: '#8f1f4d',
    muted: '#8a6171',
    border: '#f0c8d6',
    accentSoft: '#ffe5ee',
    tableHead: '#fff0f5',
    codeBackground: '#3c1c2a',
    codeForeground: '#ffe7ef',
    fontFamily:
      'Inter, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
  },
  {
    id: 'rose',
    name: '玫瑰粉',
    description: '浓郁玫红与暖粉纸面，适合品牌与提案文档',
    accent: '#be123c',
    background: '#fff3f6',
    foreground: '#491b2a',
    heading: '#7d1230',
    muted: '#895966',
    border: '#edc0cd',
    accentSoft: '#ffe0e8',
    tableHead: '#ffebef',
    codeBackground: '#37131f',
    codeForeground: '#ffe4ec',
    fontFamily:
      'Inter, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
  },
  {
    id: 'berry',
    name: '莓果粉',
    description: '深莓底色与柔亮粉光，适合电子版创意文档',
    accent: '#fb7185',
    background: '#24121b',
    foreground: '#fff1f5',
    heading: '#ffffff',
    muted: '#d4a4b4',
    border: '#5a3044',
    accentSoft: '#452333',
    tableHead: '#3a1c2c',
    codeBackground: '#160a10',
    codeForeground: '#ffe0e9',
    fontFamily:
      'Inter, "PingFang SC", "Microsoft YaHei", system-ui, sans-serif',
  },
];

const ALL_DOCUMENT_THEMES = [
  ...DOCUMENT_THEMES,
  ...PINK_DOCUMENT_THEMES,
];

const DEFAULT_SETTINGS: DocumentSettings = {
  pageSize: 'A4',
  theme: 'business',
  margin: 20,
  fontSize: 11,
  lineHeight: 1.75,
  showHeader: true,
  showPageNumber: true,
  headerText: '鱼梦工具文档',
};

const SAMPLE_MARKDOWN = `# 产品方案说明

> 把 Markdown 快速转换为可交付的 Word 与 PDF 文档。

## 一、项目背景

团队日常会使用 Markdown 记录方案、会议纪要和知识文档，但对外交付时通常仍需要 Word 或 PDF。重复排版会消耗大量时间，也容易造成版本不一致。

本工具提供从 Markdown 到正式文档的一站式排版与导出能力。

## 二、核心能力

- **实时预览**：编辑时同步呈现最终版面
- **Word 导出**：生成可继续编辑的 \`.docx\` 文件
- **PDF 导出**：自动分页，保持字体、表格与图表版式
- **文档主题**：商务、学术、极简、暖色，以及樱花粉、玫瑰粉、莓果粉七套方案
- **本地草稿**：按用户保存，刷新后仍可继续编辑

## 三、交付配置

| 配置项 | 推荐值 | 说明 |
| --- | --- | --- |
| 纸张 | A4 | 通用打印与归档 |
| 页边距 | 20mm | 适合正式文档 |
| 正文字号 | 11pt | 阅读舒适 |
| 行间距 | 1.75 | 中文长文更易读 |

## 四、使用流程

1. 导入或粘贴 Markdown 内容
2. 在右侧选择文档主题与版式
3. 检查实时预览
4. 一键导出 Word 或 PDF

### 示例代码

\`\`\`ts
const document = await exportDocument({
  format: 'pdf',
  paper: 'A4',
});
\`\`\`

---

**提示：** 导出 PDF 时会自动分页，并保留页眉与页码设置。
`;

const TEMPLATES = [
  {
    key: 'proposal',
    label: '项目方案',
    content: SAMPLE_MARKDOWN,
  },
  {
    key: 'photography',
    label: '摄影方案',
    content: PHOTOGRAPHY_PLAN_TEMPLATE,
  },
  {
    key: 'report',
    label: '工作汇报',
    content: `# 阶段工作汇报

**汇报周期：** 2026 年 12 月  
**汇报人：** 项目组

## 本阶段完成

- 完成核心功能开发与联调
- 通过完整回归测试
- 完成上线材料准备

## 关键数据

| 指标 | 当前值 | 目标值 |
| --- | ---: | ---: |
| 可用性 | 99.96% | 99.90% |
| 平均响应时间 | 180ms | 200ms |
| 问题关闭率 | 96% | 95% |

## 风险与应对

> 当前主要风险为第三方接口响应波动。已增加失败重试与降级策略，并安排上线后持续观察。

## 下一步计划

1. 完成灰度发布
2. 收集首批用户反馈
3. 按优先级进入下一迭代
`,
  },
  {
    key: 'minutes',
    label: '会议纪要',
    content: `# 项目周会纪要

**会议时间：** 2026-12-14 10:00  
**参会人员：** 产品、设计、研发、测试

## 会议结论

- 本周迭代范围保持不变
- 高风险事项每天同步进展
- 发布时间暂定本周五

## 待办事项

- [ ] 产品补充验收清单
- [ ] 研发完成接口联调
- [ ] 测试完成主流程回归
- [x] 设计交付最终稿

## 决策记录

| 决策 | 负责人 | 截止时间 |
| --- | --- | --- |
| 保留当前发布范围 | 项目经理 | 2026-12-15 |
| 增加上线监控看板 | 研发负责人 | 2026-12-16 |
`,
  },
  {
    key: 'resume',
    label: '个人简历',
    content: `# 林磊

**高级产品与全栈工程师**  
上海 · example@fishdream.ai · 138-0000-0000

## 个人简介

拥有多年企业级产品设计、前端架构与 AI 应用落地经验，擅长将复杂业务流程转化为清晰、稳定、可规模化的产品。

## 工作经历

### 鱼梦工具｜产品技术负责人

**2023.06 - 至今**

- 负责 AI 文档平台的产品规划与技术架构
- 主导合同审计、思维导图与 Markdown 工具矩阵建设
- 建立从前端体验、服务端治理到模型配置的完整链路

### 某科技有限公司｜高级前端工程师

**2020.03 - 2023.05**

- 负责数据产品前端架构与性能优化
- 推动组件体系与工程规范落地
- 核心页面首屏性能提升 45%

## 专业能力

- 产品设计：需求分析、信息架构、交互设计
- 工程能力：React、TypeScript、Node.js、Go
- AI 应用：RAG、Prompt Engineering、工作流编排
`,
  },
];

const MarkdownDocumentPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { authed, requireLogin } = useLoginGuard();
  const importState = location.state as PlanMarkdownImportState | null;
  const importedMarkdown = importState?.importedMarkdown?.trim()
    ? importState.importedMarkdown
    : '';
  const initial = useMemo(loadDocumentState, []);
  const [markdown, setMarkdown] = useState(
    importedMarkdown || initial.markdown
  );
  const [settings, setSettings] = useState(initial.settings);
  const [html, setHtml] = useState('');
  const [rendering, setRendering] = useState(false);
  const [exporting, setExporting] = useState<ExportKind | null>(null);
  const [zoom, setZoom] = useState(() =>
    defaultZoomForPageSize(initial.settings.pageSize)
  );
  const [pageCount, setPageCount] = useState(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const paperRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const isFullscreen =
    new URLSearchParams(location.search).get('fullscreen') === '1';
  const pageSpec = PAGE_SPECS[settings.pageSize];
  const activeTheme =
    ALL_DOCUMENT_THEMES.find((theme) => theme.id === settings.theme) ??
    ALL_DOCUMENT_THEMES[0];
  const documentTitle = getDocumentTitle(markdown);
  const characterCount = markdown.replace(/\s+/g, '').length;

  useEffect(() => {
    saveDocumentState({
      version: 1,
      markdown,
      settings,
    });
  }, [markdown, settings]);

  useEffect(() => {
    const incoming = location.state as PlanMarkdownImportState | null;
    if (!incoming?.importedMarkdown?.trim()) return;
    Toast.success(
      `已导入${incoming.importedSource || '策划'}内容，可直接排版导出文档`
    );
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: null,
    });
  }, [location.pathname, location.search, location.state, navigate]);

  useEffect(() => {
    let active = true;
    setRendering(true);
    processMarkdown(markdown)
      .then((result) => {
        if (active) setHtml(result);
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
    };
  }, [markdown]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (previewRef.current) {
        renderMermaidDiagrams(previewRef.current).catch(() => undefined);
      }
    }, 100);
    return () => window.clearTimeout(timer);
  }, [html]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const article = articleRef.current;
      if (!article) return;
      const marginPx = mmToPx(settings.margin);
      const contentHeight =
        article.scrollHeight +
        (settings.showHeader ? 54 : 0) +
        (settings.showPageNumber ? 42 : 0);
      const availableHeight = Math.max(
        1,
        pageSpec.height - marginPx * 2
      );
      setPageCount(
        Math.max(1, Math.ceil((contentHeight + 8) / availableHeight))
      );
    });
    return () => window.cancelAnimationFrame(frame);
  }, [html, pageSpec.height, settings]);

  const updateSetting = <K extends keyof DocumentSettings>(
    key: K,
    value: DocumentSettings[K]
  ) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const exportWord = async () => {
    if (!requireLogin('导出 Word 文档')) return;
    if (!markdown.trim() || !articleRef.current || !previewRef.current) {
      Toast.warning('请先输入需要转换的 Markdown 内容');
      return;
    }
    setExporting('word');
    try {
      await renderMermaidDiagrams(previewRef.current);
      const source = articleRef.current;
      const clone = await prepareWordContent(
        source,
        settings,
        activeTheme,
        documentTitle
      );
      const marginTwips = mmToTwips(settings.margin);
      const headerHtml = settings.showHeader
        ? `<p style="margin:0;color:${activeTheme.muted};font-family:${escapeHtml(
            activeTheme.fontFamily
          )};font-size:9pt;">${escapeHtml(
            settings.headerText || documentTitle
          )}</p>`
        : null;
      const htmlString = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${escapeHtml(
        documentTitle
      )}</title></head><body style="font-family:${escapeHtml(
        activeTheme.fontFamily
      )};color:${activeTheme.foreground};font-size:${settings.fontSize}pt;line-height:${
        settings.lineHeight
      };">${clone.innerHTML}</body></html>`;
      const module = await import('@turbodocx/html-to-docx');
      const HtmlToDocx = module.default;
      const output = await HtmlToDocx(htmlString, headerHtml, {
        orientation: 'portrait',
        pageSize: {
          width: mmToTwips(pageSpec.widthMm),
          height: mmToTwips(pageSpec.heightMm),
        },
        margins: {
          top: marginTwips,
          right: marginTwips,
          bottom: marginTwips,
          left: marginTwips,
        },
        title: documentTitle,
        creator: '鱼梦工具',
        description: '由鱼梦工具导出',
        font: wordFontName(activeTheme.id),
        fontSize: settings.fontSize * 2,
        complexScriptFontSize: settings.fontSize * 2,
        lang: 'zh-CN',
        decodeUnicode: true,
        pageNumber: settings.showPageNumber,
        footer: settings.showPageNumber,
        header: settings.showHeader,
        table: {
          row: { cantSplit: true },
          borderOptions: {
            size: 4,
            color: activeTheme.border.replace('#', ''),
          },
        },
        heading: {
          heading1: {
            font: wordFontName(activeTheme.id),
            fontSize: Math.round(settings.fontSize * 3.4),
            bold: true,
            spacing: { before: 160, after: 220 },
            keepNext: true,
          },
          heading2: {
            font: wordFontName(activeTheme.id),
            fontSize: Math.round(settings.fontSize * 2.5),
            bold: true,
            spacing: { before: 260, after: 120 },
            keepNext: true,
          },
          heading3: {
            font: wordFontName(activeTheme.id),
            fontSize: Math.round(settings.fontSize * 2.05),
            bold: true,
            spacing: { before: 220, after: 80 },
            keepNext: true,
          },
        },
        imageProcessing: {
          svgHandling: 'native',
          suppressSharpWarning: true,
        },
      });
      const blob =
        output instanceof Blob
          ? output
          : new Blob([output], {
              type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            });
      downloadBlob(blob, `${safeFileName(documentTitle)}.docx`);
      Toast.success('Word 文档已导出');
    } catch (error) {
      console.error('Word export failed', error);
      Toast.error(`Word 导出失败：${errorMessage(error)}`);
    } finally {
      setExporting(null);
    }
  };

  const exportPdf = async () => {
    if (!requireLogin('导出 PDF 文档')) return;
    if (!markdown.trim() || !articleRef.current || !previewRef.current) {
      Toast.warning('请先输入需要转换的 Markdown 内容');
      return;
    }
    setExporting('pdf');
    let exportRoot: HTMLDivElement | null = null;
    try {
      await renderMermaidDiagrams(previewRef.current);
      await waitForImages(articleRef.current);
      const built = buildPdfPages(
        articleRef.current,
        settings,
        activeTheme,
        pageSpec,
        documentTitle
      );
      exportRoot = built.root;
      setPageCount(built.pages.length);
      const { jsPDF } = await import('jspdf');
      const widthPt = mmToPt(pageSpec.widthMm);
      const heightPt = mmToPt(pageSpec.heightMm);
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: [widthPt, heightPt],
        compress: true,
      });
      pdf.setProperties({
        title: documentTitle,
        subject: 'Converted by 鱼梦工具',
        author: '鱼梦工具',
        creator: '鱼梦工具 Markdown Document',
      });
      for (let index = 0; index < built.pages.length; index += 1) {
        const canvas = await toCanvas(built.pages[index], {
          width: pageSpec.width,
          height: pageSpec.height,
          pixelRatio: 2,
          backgroundColor: '#ffffff',
          cacheBust: true,
        });
        const image = canvas.toDataURL('image/jpeg', 0.94);
        if (index > 0) {
          pdf.addPage([widthPt, heightPt], 'portrait');
        }
        pdf.addImage(
          image,
          'JPEG',
          0,
          0,
          widthPt,
          heightPt,
          undefined,
          'FAST'
        );
      }
      pdf.save(`${safeFileName(documentTitle)}.pdf`);
      Toast.success(`PDF 已导出，共 ${built.pages.length} 页`);
    } catch (error) {
      console.error('PDF export failed', error);
      Toast.error(`PDF 导出失败：${errorMessage(error)}`);
    } finally {
      exportRoot?.remove();
      setExporting(null);
    }
  };

  const exportMarkdown = () => {
    if (!requireLogin('导出 Markdown')) return;
    downloadBlob(
      new Blob([markdown], { type: 'text/markdown;charset=utf-8' }),
      `${safeFileName(documentTitle)}.md`
    );
    Toast.success('Markdown 已导出');
  };

  const printDocument = () => {
    if (!requireLogin('打印 / 导出文档')) return;
    if (!articleRef.current) return;
    const printWindow = window.open('', '_blank', 'noopener,noreferrer');
    if (!printWindow) {
      Toast.warning('浏览器阻止了打印窗口，请允许弹出窗口后重试');
      return;
    }
    const margin = `${settings.margin}mm`;
    printWindow.document.write(`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${escapeHtml(
      documentTitle
    )}</title><style>
      @page { size: ${pageSpec.widthMm}mm ${pageSpec.heightMm}mm; margin: ${margin}; }
      * { box-sizing: border-box; }
      body { margin: 0; color: ${activeTheme.foreground}; font-family: ${
        activeTheme.fontFamily
      }; font-size: ${settings.fontSize}pt; line-height: ${settings.lineHeight}; }
      h1,h2,h3,h4 { color: ${activeTheme.heading}; line-height: 1.35; break-after: avoid; }
      h1 { font-size: ${settings.fontSize * 1.95}pt; }
      h2 { font-size: ${settings.fontSize * 1.35}pt; }
      h3 { font-size: ${settings.fontSize * 1.12}pt; }
      p,li { color: ${activeTheme.foreground}; }
      strong,a { color: ${activeTheme.accent}; }
      blockquote { margin: 1em 0; padding: 9pt 11pt; border-left: 3pt solid ${
        activeTheme.accent
      }; background: ${activeTheme.accentSoft}; color: ${activeTheme.muted}; }
      pre { padding: 10pt; border-radius: 4pt; white-space: pre-wrap; background: ${
        activeTheme.codeBackground
      }; color: ${activeTheme.codeForeground}; }
      code { font-family: Consolas, monospace; }
      table { width: 100%; border-collapse: collapse; break-inside: auto; }
      tr { break-inside: avoid; }
      th,td { padding: 6pt; border: 1px solid ${activeTheme.border}; text-align: left; }
      th { background: ${activeTheme.tableHead}; }
      img { max-width: 100%; height: auto; }
      figure { margin: 1.2em 0; page-break-inside: avoid; }
      figcaption { margin-top: 6pt; color: ${activeTheme.muted}; font-size: 0.82em; line-height: 1.5; text-align: center; }
      .mermaid { text-align: center; overflow: hidden; }
      hr { border: 0; border-top: 1px solid ${activeTheme.border}; }
    </style></head><body>${articleRef.current.innerHTML}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    window.setTimeout(() => printWindow.print(), 180);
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

  const paperStyle = {
    width: pageSpec.width,
    minHeight: pageSpec.height,
    padding: mmToPx(settings.margin),
    zoom,
    fontSize: `${settings.fontSize}pt`,
    lineHeight: settings.lineHeight,
    ...themeCssVariables(activeTheme),
  } as React.CSSProperties;

  return (
    <div className="md-doc-workspace">
      <header className="md-doc-topbar">
        <div className="md-doc-heading">
          <span className="md-doc-eyebrow">MARKDOWN TO DOCUMENT</span>
          <h1>Markdown 转 Word / PDF</h1>
        </div>
        <div className="md-doc-status">
          <span className="md-doc-status__dot" />
          <span>自动保存</span>
          <Tag size="small">{characterCount} 字符</Tag>
          <Tag color="blue" size="small">
            {pageSpec.label} · 约 {pageCount} 页
          </Tag>
        </div>
        <div className="md-doc-topbar__actions">
          <Button
            icon={<IconRefresh />}
            onClick={() => setMarkdown(SAMPLE_MARKDOWN)}
          >
            示例
          </Button>
          <Button theme="borderless" onClick={toggleFullscreen}>
            {isFullscreen ? <IconMinimize /> : <IconMaximize />}
            {isFullscreen ? '退出全屏' : '全屏'}
          </Button>
          <Button
            className="md-doc-mobile-settings"
            theme="borderless"
            onClick={() => setSettingsOpen((current) => !current)}
          >
            版式
          </Button>
          <Button
            icon={<IconFile />}
            loading={exporting === 'word'}
            disabled={exporting !== null}
            onClick={exportWord}
          >
            Word
          </Button>
          <Button
            type="primary"
            icon={<IconDownload />}
            loading={exporting === 'pdf'}
            disabled={exporting !== null}
            onClick={exportPdf}
          >
            PDF
          </Button>
          <Dropdown
            trigger="click"
            position="bottomRight"
            render={
              <Dropdown.Menu>
                <Dropdown.Item onClick={printDocument}>
                  浏览器打印 / 可搜索 PDF
                </Dropdown.Item>
                <Dropdown.Item onClick={exportMarkdown}>
                  导出 Markdown
                </Dropdown.Item>
              </Dropdown.Menu>
            }
          >
            <Button theme="borderless">更多</Button>
          </Dropdown>
        </div>
      </header>

      <div className="md-doc-body">
        <section className="md-doc-editor">
          <div className="md-doc-panel-head">
            <div>
              <strong>Markdown 编辑</strong>
              <Text type="tertiary" size="small">
                {authed
                  ? '支持 GFM、公式、代码、表格和 Mermaid'
                  : '支持 GFM、公式、代码、表格和 Mermaid；游客可编辑预览，AI 与导出需登录'}
              </Text>
            </div>
            <div className="md-doc-panel-actions">
              <MarkdownAIAssistant
                target="document"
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
            value={markdown}
            onChange={(event) => setMarkdown(event.target.value)}
            spellCheck={false}
            placeholder="粘贴或输入 Markdown，随后导出 Word 或 PDF..."
          />
          <div className="md-doc-editor__footer">
            <span>{markdown.split('\n').length} 行</span>
            <span>Markdown</span>
          </div>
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

        <section className="md-doc-preview" ref={previewRef}>
          <div className="md-doc-panel-head md-doc-preview__head">
            <div>
              <strong>文档预览</strong>
              <Text type="tertiary" size="small">
                {pageSpec.label} · {settings.margin}mm 页边距
              </Text>
            </div>
            <div className="md-doc-preview-tools">
              <Tag color="green" size="small">
                {rendering ? '排版中' : '已同步'}
              </Tag>
              <div className="md-doc-zoom">
                {[0.6, 0.8, 1].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={zoom === value ? 'is-active' : ''}
                    onClick={() => setZoom(value)}
                  >
                    {Math.round(value * 100)}%
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="md-doc-stage">
            <Spin spinning={rendering}>
              <div
                ref={paperRef}
                className="md-doc-paper"
                style={paperStyle}
              >
                {settings.showHeader ? (
                  <header className="md-doc-page-header">
                    <span>{settings.headerText || documentTitle}</span>
                    <span>鱼梦工具</span>
                  </header>
                ) : null}
                <article
                  ref={articleRef}
                  className="md-doc-markdown md-image-markdown"
                  style={{
                    fontFamily: activeTheme.fontFamily,
                    fontSize: `${settings.fontSize}pt`,
                    lineHeight: settings.lineHeight,
                  }}
                  dangerouslySetInnerHTML={{
                    __html:
                      html ||
                      '<h1>开始输入 Markdown</h1><p>内容会在这里实时排版。</p>',
                  }}
                />
                {settings.showPageNumber ? (
                  <footer className="md-doc-page-footer">
                    <span>1</span>
                  </footer>
                ) : null}
              </div>
            </Spin>
          </div>
        </section>

        <aside
          className={[
            'md-doc-settings',
            settingsOpen ? 'is-open' : '',
          ].join(' ')}
        >
          <div className="md-doc-settings__head">
            <div>
              <span className="md-doc-eyebrow">DOCUMENT SETUP</span>
              <strong>文档版式</strong>
            </div>
            <button
              type="button"
              className="md-doc-settings__close"
              onClick={() => setSettingsOpen(false)}
            >
              完成
            </button>
          </div>

          <section className="md-doc-setting-group">
            <span className="md-doc-setting-label">文档主题</span>
            <div className="md-doc-theme-grid">
              {DOCUMENT_THEMES.map((theme) => (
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
                    className="md-doc-theme-swatch"
                    style={{ background: theme.background }}
                  >
                    <i style={{ background: theme.heading }} />
                    <b style={{ background: theme.accent }} />
                    <em style={{ background: theme.border }} />
                  </span>
                  <span>
                    <strong>{theme.name}</strong>
                    <small>{theme.description}</small>
                  </span>
                </button>
              ))}
              <div className="md-doc-theme-series">
                <span>粉色系列</span>
                <small>PINK SERIES</small>
              </div>
              {PINK_DOCUMENT_THEMES.map((theme) => (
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
                    className="md-doc-theme-swatch"
                    style={{ background: theme.background }}
                  >
                    <i style={{ background: theme.heading }} />
                    <b style={{ background: theme.accent }} />
                    <em style={{ background: theme.border }} />
                  </span>
                  <span>
                    <strong>{theme.name}</strong>
                    <small>{theme.description}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="md-doc-setting-group">
            <span className="md-doc-setting-label">纸张尺寸</span>
            <div className="md-doc-segment md-doc-segment--three">
              {(Object.keys(PAGE_SPECS) as PageSizeId[]).map((size) => (
                <button
                  key={size}
                  type="button"
                  className={settings.pageSize === size ? 'is-active' : ''}
                  onClick={() => {
                    updateSetting('pageSize', size);
                    setZoom(defaultZoomForPageSize(size));
                  }}
                >
                  {PAGE_SPECS[size].label}
                </button>
              ))}
            </div>
          </section>

          <section className="md-doc-setting-group">
            <span className="md-doc-setting-label">页边距</span>
            <div className="md-doc-segment">
              {[15, 20, 25, 30].map((margin) => (
                <button
                  key={margin}
                  type="button"
                  className={settings.margin === margin ? 'is-active' : ''}
                  onClick={() => updateSetting('margin', margin)}
                >
                  {margin}mm
                </button>
              ))}
            </div>
          </section>

          <section className="md-doc-setting-group">
            <span className="md-doc-setting-label">正文字号</span>
            <div className="md-doc-segment">
              {[10, 10.5, 11, 12].map((fontSize) => (
                <button
                  key={fontSize}
                  type="button"
                  className={
                    settings.fontSize === fontSize ? 'is-active' : ''
                  }
                  onClick={() => updateSetting('fontSize', fontSize)}
                >
                  {fontSize}pt
                </button>
              ))}
            </div>
          </section>

          <section className="md-doc-setting-group">
            <span className="md-doc-setting-label">行间距</span>
            <div className="md-doc-segment md-doc-segment--three">
              {[1.6, 1.75, 2].map((lineHeight) => (
                <button
                  key={lineHeight}
                  type="button"
                  className={
                    settings.lineHeight === lineHeight ? 'is-active' : ''
                  }
                  onClick={() => updateSetting('lineHeight', lineHeight)}
                >
                  {lineHeight}
                </button>
              ))}
            </div>
          </section>

          <section className="md-doc-setting-group">
            <span className="md-doc-setting-label">页眉文字</span>
            <Input
              value={settings.headerText}
              maxLength={80}
              disabled={!settings.showHeader}
              onChange={(value) => updateSetting('headerText', value)}
              placeholder={documentTitle}
            />
          </section>

          <section className="md-doc-setting-group md-doc-checkboxes">
            <Checkbox
              checked={settings.showHeader}
              onChange={(event) =>
                updateSetting('showHeader', Boolean(event.target.checked))
              }
            >
              显示页眉
            </Checkbox>
            <Checkbox
              checked={settings.showPageNumber}
              onChange={(event) =>
                updateSetting('showPageNumber', Boolean(event.target.checked))
              }
            >
              显示页码
            </Checkbox>
          </section>

          <div className="md-doc-export-card">
            <span>当前输出</span>
            <strong>
              {pageSpec.label} · {settings.fontSize}pt · {pageCount} 页
            </strong>
            <p>Word 可继续编辑；PDF 自动分页并保持当前版式。</p>
          </div>
        </aside>
      </div>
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

async function renderMermaidDiagrams(container: HTMLElement) {
  const nodes = Array.from(
    container.querySelectorAll<HTMLElement>(
      '.md-doc-markdown .mermaid:not([data-processed])'
    )
  );
  if (nodes.length === 0) return;
  const { default: mermaid } = await import('mermaid');
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    fontFamily: 'Inter, "PingFang SC", sans-serif',
    themeVariables: {
      primaryColor: '#eff6ff',
      primaryTextColor: '#1e293b',
      primaryBorderColor: '#bfdbfe',
      lineColor: '#64748b',
      secondaryColor: '#f8fafc',
      tertiaryColor: '#ffffff',
    },
  });
  try {
    await mermaid.run({ nodes });
  } catch {
    // Invalid diagrams remain visible instead of blocking the editor.
  }
}

async function prepareWordContent(
  source: HTMLElement,
  settings: DocumentSettings,
  theme: DocumentTheme,
  title: string
) {
  const clone = source.cloneNode(true) as HTMLElement;
  const originalDiagrams = Array.from(
    source.querySelectorAll<HTMLElement>('.mermaid')
  );
  const clonedDiagrams = Array.from(
    clone.querySelectorAll<HTMLElement>('.mermaid')
  );
  await Promise.all(
    clonedDiagrams.map(async (diagram, index) => {
      const original = originalDiagrams[index];
      if (!original?.querySelector('svg')) {
        diagram.textContent = '[Mermaid 图表]';
        return;
      }
      try {
        const image = await toPng(original, {
          pixelRatio: 2,
          backgroundColor: '#ffffff',
          cacheBust: true,
        });
        const img = document.createElement('img');
        img.src = image;
        img.alt = 'Mermaid diagram';
        img.setAttribute(
          'style',
          'display:block;max-width:100%;height:auto;margin:12pt auto;'
        );
        diagram.replaceWith(img);
      } catch {
        diagram.textContent = '[Mermaid 图表]';
      }
    })
  );
  await prepareWordImages(clone);
  clone.querySelectorAll('.katex').forEach((formula) => {
    const tex =
      formula.querySelector('annotation[encoding="application/x-tex"]')
        ?.textContent || formula.textContent || '';
    const span = document.createElement('span');
    span.textContent = tex;
    span.setAttribute(
      'style',
      `color:${theme.accent};font-family:Consolas,monospace;font-size:${settings.fontSize}pt;`
    );
    formula.replaceWith(span);
  });
  clone.querySelectorAll('input[type="checkbox"]').forEach((input) => {
    const checked = (input as HTMLInputElement).checked;
    input.replaceWith(document.createTextNode(checked ? '☑ ' : '☐ '));
  });
  const headingSizes: Record<string, number> = {
    h1: settings.fontSize * 1.95,
    h2: settings.fontSize * 1.35,
    h3: settings.fontSize * 1.12,
    h4: settings.fontSize,
    h5: settings.fontSize,
    h6: settings.fontSize,
  };
  Object.entries(headingSizes).forEach(([tag, size]) => {
    clone.querySelectorAll(tag).forEach((heading) => {
      heading.setAttribute(
        'style',
        `color:${theme.heading};font-family:${theme.fontFamily};font-size:${size}pt;font-weight:700;line-height:1.35;margin:16pt 0 8pt;`
      );
    });
  });
  clone.querySelectorAll('p, li').forEach((block) => {
    block.setAttribute(
      'style',
      `color:${theme.foreground};font-family:${theme.fontFamily};font-size:${settings.fontSize}pt;line-height:${settings.lineHeight};margin:6pt 0;`
    );
  });
  clone.querySelectorAll('strong').forEach((strong) => {
    strong.setAttribute(
      'style',
      `color:${theme.accent};font-weight:700;`
    );
  });
  clone.querySelectorAll('a').forEach((link) => {
    link.setAttribute(
      'style',
      `color:${theme.accent};text-decoration:underline;`
    );
  });
  clone.querySelectorAll('blockquote').forEach((quote) => {
    quote.setAttribute(
      'style',
      `margin:12pt 0;padding:9pt 12pt;border-left:3pt solid ${theme.accent};background:${theme.accentSoft};color:${theme.muted};`
    );
  });
  clone.querySelectorAll('pre').forEach((pre) => {
    pre.setAttribute(
      'style',
      `margin:12pt 0;padding:10pt;background:${theme.codeBackground};color:${theme.codeForeground};font-family:Consolas,monospace;font-size:${Math.max(
        8,
        settings.fontSize - 1.5
      )}pt;white-space:pre-wrap;`
    );
  });
  clone.querySelectorAll('pre code').forEach((code) => {
    code.setAttribute(
      'style',
      `background:transparent;color:${theme.codeForeground};`
    );
  });
  clone
    .querySelectorAll('code:not(pre code)')
    .forEach((code) => {
      code.setAttribute(
        'style',
        `padding:1pt 3pt;background:${theme.accentSoft};color:${theme.accent};font-family:Consolas,monospace;`
      );
    });
  clone.querySelectorAll('table').forEach((table) => {
    table.setAttribute(
      'style',
      `width:100%;margin:12pt 0;border-collapse:collapse;border:1pt solid ${theme.border};`
    );
  });
  clone.querySelectorAll('th, td').forEach((cell) => {
    cell.setAttribute(
      'style',
      `padding:6pt 7pt;border:1pt solid ${theme.border};text-align:left;font-family:${theme.fontFamily};font-size:${Math.max(
        8,
        settings.fontSize - 0.5
      )}pt;`
    );
  });
  clone.querySelectorAll('th').forEach((cell) => {
    cell.setAttribute(
      'style',
      `padding:6pt 7pt;border:1pt solid ${theme.border};background:${theme.tableHead};color:${theme.heading};font-weight:700;text-align:left;`
    );
  });
  clone.querySelectorAll('figure.md-image-figure').forEach((figure) => {
    figure.setAttribute(
      'style',
      'margin:12pt 0;page-break-inside:avoid;break-inside:avoid;'
    );
  });
  clone.querySelectorAll('img').forEach((image) => {
    image.setAttribute(
      'style',
      'display:block;width:100%;max-width:100%;height:auto;margin:10pt auto;'
    );
  });
  clone
    .querySelectorAll('figure.md-image-figure figcaption')
    .forEach((caption) => {
      caption.setAttribute(
        'style',
        `margin:4pt 0 0;color:${theme.muted};font-family:${
          theme.fontFamily
        };font-size:${Math.max(
          8,
          settings.fontSize - 1.5
        )}pt;line-height:1.5;text-align:center;`
      );
    });
  clone.querySelectorAll('hr').forEach((line) => {
    line.setAttribute(
      'style',
      `border:0;border-top:1pt solid ${theme.border};margin:14pt 0;`
    );
  });
  clone.setAttribute(
    'style',
    `font-family:${theme.fontFamily};color:${theme.foreground};font-size:${settings.fontSize}pt;line-height:${settings.lineHeight};`
  );
  clone.setAttribute('data-document-title', title);
  return clone;
}

async function prepareWordImages(clone: HTMLElement) {
  const images = Array.from(clone.querySelectorAll('img'));
  await Promise.all(
    images.map(async (image) => {
      const rawSource = image.getAttribute('src')?.trim() || '';
      if (!rawSource || rawSource.startsWith('data:')) return;
      try {
        const absoluteUrl = new URL(rawSource, window.location.href).href;
        const response = await fetch(absoluteUrl, {
          credentials: 'same-origin',
        });
        if (!response.ok) return;
        const blob = await response.blob();
        const isSvg =
          blob.type.includes('svg') || /\.svg(?:[?#]|$)/i.test(rawSource);
        if (isSvg) {
          image.setAttribute('src', await svgBlobToPngDataUrl(blob));
          return;
        }
        image.setAttribute('src', await blobToDataUrl(blob));
      } catch {
        // 保留原始地址，让 Word 导出库继续尝试加载。
      }
    })
  );
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.readAsDataURL(blob);
  });
}

async function svgBlobToPngDataUrl(blob: Blob) {
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.decoding = 'async';
    image.src = objectUrl;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('SVG 图片加载失败'));
    });
    const naturalWidth = image.naturalWidth || 1200;
    const naturalHeight = image.naturalHeight || 720;
    const ratio = Math.min(
      2,
      1800 / Math.max(naturalWidth, naturalHeight, 1)
    );
    const width = Math.max(1, Math.round(naturalWidth * ratio));
    const height = Math.max(1, Math.round(naturalHeight * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法创建图片画布');
    context.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function buildPdfPages(
  source: HTMLElement,
  settings: DocumentSettings,
  theme: DocumentTheme,
  pageSpec: PageSpec,
  title: string
) {
  const root = document.createElement('div');
  root.className = 'md-doc-pdf-export';
  root.style.width = `${pageSpec.width}px`;
  document.body.appendChild(root);

  const marginPx = mmToPx(settings.margin);
  const contentHeight = pageSpec.height - marginPx * 2;
  const pages: HTMLDivElement[] = [];

  const createPage = () => {
    const page = document.createElement('div');
    page.className = 'md-doc-pdf-page';
    page.style.width = `${pageSpec.width}px`;
    page.style.height = `${pageSpec.height}px`;
    page.style.background = theme.background;
    page.style.setProperty('--card-bg', theme.background);
    page.style.setProperty('--card-text', theme.foreground);
    page.style.setProperty('--card-heading', theme.heading);
    page.style.setProperty('--card-muted', theme.muted);
    page.style.setProperty('--card-accent', theme.accent);
    page.style.setProperty('--card-accent-soft', theme.accentSoft);
    page.style.setProperty('--card-border', theme.border);
    page.style.setProperty('--card-code-bg', theme.codeBackground);
    page.style.setProperty('--card-code-text', theme.codeForeground);
    page.style.setProperty('--card-table-head', theme.tableHead);

    if (settings.showHeader) {
      const header = document.createElement('div');
      header.className = 'md-doc-pdf-page__header';
      header.style.top = `${Math.max(16, marginPx * 0.4)}px`;
      header.style.left = `${marginPx}px`;
      header.style.right = `${marginPx}px`;
      header.innerHTML = `<span>${escapeHtml(
        settings.headerText || title
      )}</span><span>鱼梦工具</span>`;
      page.appendChild(header);
    }

    const body = document.createElement('div');
    body.className = 'md-doc-markdown md-image-markdown';
    body.style.position = 'absolute';
    body.style.top = `${marginPx}px`;
    body.style.left = `${marginPx}px`;
    body.style.right = `${marginPx}px`;
    body.style.height = `${contentHeight}px`;
    body.style.overflow = 'hidden';
    body.style.fontFamily = theme.fontFamily;
    body.style.fontSize = `${settings.fontSize}pt`;
    body.style.lineHeight = String(settings.lineHeight);
    const flow = document.createElement('div');
    flow.className = 'md-doc-pdf-flow';
    body.appendChild(flow);
    page.appendChild(body);

    if (settings.showPageNumber) {
      const footer = document.createElement('div');
      footer.className = 'md-doc-pdf-page__footer';
      footer.style.bottom = `${Math.max(12, marginPx * 0.32)}px`;
      footer.style.left = `${marginPx}px`;
      footer.style.right = `${marginPx}px`;
      footer.innerHTML = `<span>${escapeHtml(
        title
      )}</span><span data-page-number></span>`;
      page.appendChild(footer);
    }

    root.appendChild(page);
    pages.push(page);
    return { page, body: flow };
  };

  let current = createPage();
  Array.from(source.children).forEach((node) => {
    const clone = node.cloneNode(true) as HTMLElement;
    const isMajorHeading = /^H[12]$/.test(node.tagName);
    if (
      isMajorHeading &&
      current.body.children.length > 0 &&
      current.body.scrollHeight > contentHeight * 0.78
    ) {
      current = createPage();
    }
    current.body.appendChild(clone);
    if (current.body.scrollHeight > contentHeight) {
      if (current.body.children.length > 1) {
        current.body.removeChild(clone);
        current = createPage();
        current.body.appendChild(clone);
      }
    }
  });

  pages.forEach((page, index) => {
    const label = page.querySelector<HTMLElement>('[data-page-number]');
    if (label) label.textContent = `${index + 1} / ${pages.length}`;
  });
  return { root, pages };
}

function themeCssVariables(theme: DocumentTheme) {
  return {
    '--card-bg': theme.background,
    '--card-text': theme.foreground,
    '--card-heading': theme.heading,
    '--card-muted': theme.muted,
    '--card-accent': theme.accent,
    '--card-accent-soft': theme.accentSoft,
    '--card-border': theme.border,
    '--card-code-bg': theme.codeBackground,
    '--card-code-text': theme.codeForeground,
    '--card-table-head': theme.tableHead,
  } as React.CSSProperties;
}

function loadDocumentState(): DocumentState {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) {
      return {
        version: 1,
        markdown: SAMPLE_MARKDOWN,
        settings: DEFAULT_SETTINGS,
      };
    }
    const parsed = JSON.parse(raw) as Partial<DocumentState>;
    const pageSize = (
      Object.keys(PAGE_SPECS) as PageSizeId[]
    ).includes(parsed.settings?.pageSize as PageSizeId)
      ? (parsed.settings?.pageSize as PageSizeId)
      : DEFAULT_SETTINGS.pageSize;
    const theme = ALL_DOCUMENT_THEMES.some(
      (item) => item.id === parsed.settings?.theme
    )
      ? (parsed.settings?.theme as DocumentThemeId)
      : DEFAULT_SETTINGS.theme;
    return {
      version: 1,
      markdown:
        typeof parsed.markdown === 'string'
          ? parsed.markdown
          : SAMPLE_MARKDOWN,
      settings: {
        ...DEFAULT_SETTINGS,
        ...parsed.settings,
        pageSize,
        theme,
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

function saveDocumentState(state: DocumentState) {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(state));
  } catch {
    // Editing remains available when browser storage is disabled.
  }
}

function storageKey() {
  const token = getToken();
  if (!token) return `${STORAGE_PREFIX}anonymous`;
  try {
    const payload = JwtHelper.decode(token.replace(/^Bearer\s+/i, ''));
    return `${STORAGE_PREFIX}${String(
      payload.userId ?? payload.sub ?? 'anonymous'
    )}`;
  } catch {
    return `${STORAGE_PREFIX}anonymous`;
  }
}

function getDocumentTitle(markdown: string) {
  const title =
    markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() ||
    markdown
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean) ||
    '未命名文档';
  return title.replace(/[*_`>#]/g, '').slice(0, 60);
}

function safeFileName(title: string) {
  return title.replace(/[\\/:*?"<>|]/g, '-').trim() || 'markdown-document';
}

function defaultZoomForPageSize(pageSize: PageSizeId) {
  if (pageSize === 'A3') return 0.6;
  if (pageSize === 'Letter') return 0.75;
  return 0.8;
}

function wordFontName(theme: DocumentThemeId) {
  if (theme === 'academic') return 'SimSun';
  return 'Microsoft YaHei';
}

function mmToPx(value: number) {
  return Math.round((value * 96) / 25.4);
}

function mmToTwips(value: number) {
  return Math.round((value * 1440) / 25.4);
}

function mmToPt(value: number) {
  return (value * 72) / 25.4;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function downloadBlob(blob: Blob, filename: string) {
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
  }, 200);
}

async function waitForImages(container: HTMLElement) {
  const images = Array.from(container.querySelectorAll('img'));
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

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '操作失败';
}

export default MarkdownDocumentPage;
