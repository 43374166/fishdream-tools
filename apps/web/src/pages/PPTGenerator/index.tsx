import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Progress,
  Select,
  SideSheet,
  Spin,
  Tag,
  TextArea,
  Toast,
  Upload,
} from '@douyinfe/semi-ui';
import {
  IconArrowLeft,
  IconArrowDown,
  IconArrowRight,
  IconArrowUp,
  IconDelete,
  IconDownload,
  IconEdit,
  IconFile,
  IconPlus,
  IconRefresh,
  IconUpload,
} from '@douyinfe/semi-icons';
import type { BeforeUploadProps } from '@douyinfe/semi-ui/lib/es/upload';
import { extractPPTSource, generatePPT } from '@/api/PPT';
import { useFileUpload } from '@/features/ai/useFileUpload';
import { ocrCacheKey, recognizeFiles } from '@/features/ai/ocrEngine';
import { getToken } from '@/utils/storage';
import { JwtHelper } from '@/utils/jwt';
import { AiEntitlementHint } from '@/components/MembershipEntitlement';
import { exportDeckToPPTX } from './ppt-export';
import {
  getPPTTheme,
  PPT_THEMES,
  PPT_THEME_OPTIONS,
} from './ppt-themes';
import './ppt-generator.scss';

interface PPTGenerationSettings {
  title: string;
  topic: string;
  audience: string;
  style: Api.PPT.ThemeId;
  requirements: string;
}

interface PPTSnapshot {
  version: 1;
  sourceText: string;
  sourceName: string;
  settings: PPTGenerationSettings;
  deck: Api.PPT.Deck | null;
  selectedId: string;
}

const DEFAULT_SETTINGS: PPTGenerationSettings = {
  title: '',
  topic: '',
  audience: '',
  style: 'business_blue',
  requirements: '',
};

const SLIDE_TYPES: Array<{ value: Api.PPT.SlideType; label: string }> = [
  { value: 'cover', label: '封面页' },
  { value: 'agenda', label: '目录页' },
  { value: 'section', label: '章节过渡页' },
  { value: 'content', label: '要点内容页' },
  { value: 'cards', label: '卡片内容页' },
  { value: 'metrics', label: '数据指标页' },
  { value: 'timeline', label: '时间线 / 流程页' },
  { value: 'quote', label: '金句页' },
  { value: 'closing', label: '结束页' },
];

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp']);
const SUPPORTED_EXTENSIONS = new Set([
  'pdf',
  'docx',
  'doc',
  'txt',
  'md',
  ...IMAGE_EXTENSIONS,
]);

const EMPTY_DECK: Api.PPT.Deck = {
  title: '',
  subtitle: '',
  theme: 'business_blue',
  summary: '',
  keywords: [],
  slides: [],
};

const PPTGenerator: React.FC = () => {
  const [initial] = useState<PPTSnapshot | null>(() => loadSnapshot());
  const [sourceText, setSourceText] = useState(initial?.sourceText ?? '');
  const [sourceName, setSourceName] = useState(initial?.sourceName ?? '');
  const [sourceMeta, setSourceMeta] = useState<Api.PPT.ExtractResponse | null>(null);
  const [settings, setSettings] = useState<PPTGenerationSettings>(
    initial?.settings ? { ...DEFAULT_SETTINGS, ...initial.settings } : DEFAULT_SETTINGS
  );
  const [deck, setDeck] = useState<Api.PPT.Deck | null>(initial?.deck ?? null);
  const [selectedId, setSelectedId] = useState(initial?.selectedId ?? '');
  const [fileBusy, setFileBusy] = useState(false);
  const [fileStage, setFileStage] = useState('');
  const [ocrProgress, setOcrProgress] = useState(0);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [editDraft, setEditDraft] = useState<Api.PPT.Slide | null>(null);
  const [motionDirection, setMotionDirection] = useState<
    'next' | 'prev' | 'replay' | null
  >(null);
  const [motionSequence, setMotionSequence] = useState(0);
  const sourceRef = useRef<HTMLTextAreaElement | null>(null);
  const { upload, progress: uploadProgress } = useFileUpload();

  const selectedIndex = deck?.slides.findIndex((item) => item.id === selectedId) ?? -1;
  const selectedSlide =
    selectedIndex >= 0 && deck
      ? deck.slides[selectedIndex]
      : deck?.slides[0] ?? null;
  const activeTheme = getPPTTheme(deck?.theme ?? settings.style);

  useEffect(() => {
    saveSnapshot({
      version: 1,
      sourceText,
      sourceName,
      settings,
      deck,
      selectedId,
    });
  }, [deck, selectedId, settings, sourceName, sourceText]);

  const updateSettings = <K extends keyof PPTGenerationSettings>(
    key: K,
    value: PPTGenerationSettings[K]
  ) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const selectSourceFile = (before: BeforeUploadProps) => {
    const file = before.file.fileInstance;
    if (!file) return false;
    const ext = extensionOf(file.name);
    if (!SUPPORTED_EXTENSIONS.has(ext)) {
      Toast.warning('支持 PDF、Word、Markdown、TXT 和常见图片格式');
      return false;
    }
    if (ext === 'doc') {
      Toast.warning('暂不支持旧版 DOC，请在 Word 中另存为 DOCX 后上传');
      return false;
    }
    if (file.size > 100 * 1024 * 1024) {
      Toast.warning('文件不能超过 100MB');
      return false;
    }
    setSourceFile(file);
    void parseSourceFile(file);
    return false;
  };

  const parseSourceFile = async (file: File) => {
    setFileBusy(true);
    setOcrProgress(0);
    setFileStage('正在上传源文件');
    const ext = extensionOf(file.name);
    try {
      const info = await upload(file);
      let extractedText = '';
      setFileStage('正在提炼文档结构');
      let response = await extractPPTSource({
        fileId: Number(info.id),
      });
      if (
        !response.data &&
        (IMAGE_EXTENSIONS.has(ext) || ext === 'pdf') &&
        isOCRImportError(response.error)
      ) {
        setFileStage('没有可直接提取的文字，正在本地识别');
        const ocr = await recognizeFiles(
          [file],
          (progress, message) => {
            setOcrProgress(progress);
            setFileStage(message);
          },
          ocrCacheKey(info.fileHash)
        );
        extractedText = ocr.text.trim();
        if (extractedText.length < 20) {
          throw new Error('未能识别出足够的文字，请上传更清晰的文件');
        }
        setFileStage('文字识别完成，正在整理为 PPT 源内容');
        response = await extractPPTSource({
          fileId: Number(info.id),
          extractedText,
        });
      }
      if (!response.data) throw new Error(errorText(response.error, '源文件解析失败'));
      const data = response.data;
      setSourceText(data.text);
      setSourceName(file.name);
      setSourceMeta(data);
      if (!settings.title.trim() && data.title) {
        updateSettings('title', data.title);
      }
      Toast.success(
        data.cached
          ? `已复用之前提取的 ${data.charCount.toLocaleString()} 字内容，无需重复解析`
          : `已提取 ${data.charCount.toLocaleString()} 字，可继续增删后生成 PPT`
      );
    } catch (error) {
      Toast.error(errorMessage(error));
    } finally {
      setFileBusy(false);
      setFileStage('');
      setOcrProgress(0);
    }
  };

  const generateNow = async () => {
    setGenerating(true);
    try {
      const response = await generatePPT({
        title: settings.title,
        topic: settings.topic,
        audience: settings.audience,
        style: settings.style,
        requirements: settings.requirements,
        language: '简体中文',
        sourceText: sourceText.trim() || undefined,
        sourceName: sourceName || undefined,
      });
      if (!response.data) throw new Error(errorText(response.error, 'AI 生成 PPT 失败'));
      const nextDeck = response.data.deck;
      setDeck(nextDeck);
      setSelectedId(nextDeck.slides[0]?.id ?? '');
      Toast.success(
        response.data.cached
          ? `已复用之前生成的 ${nextDeck.slides.length} 页演示文稿，未重复调用 AI`
          : `已生成 ${nextDeck.slides.length} 页演示文稿`
      );
    } catch (error) {
      Toast.error(errorMessage(error));
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerate = () => {
    if (
      sourceText.trim().length < 20 &&
      !settings.title.trim() &&
      !settings.topic.trim() &&
      !settings.requirements.trim()
    ) {
      Toast.warning('请先上传文件、粘贴内容，或填写演示标题/主题');
      return;
    }
    if (deck?.slides.length) {
      Modal.confirm({
        title: '重新生成会替换当前演示文稿',
        content: '当前手动修改过的幻灯片会被新内容替换，是否继续？',
        okText: '重新生成',
        cancelText: '取消',
        onOk: generateNow,
      });
      return;
    }
    void generateNow();
  };

  const selectSlide = (id: string) => {
    const targetIndex = deck?.slides.findIndex((slide) => slide.id === id) ?? -1;
    if (targetIndex >= 0 && targetIndex !== selectedIndex) {
      setMotionDirection(targetIndex > selectedIndex ? 'next' : 'prev');
      setMotionSequence((value) => value + 1);
    }
    setSelectedId(id);
    setEditVisible(false);
  };

  const goToSlide = (targetIndex: number, direction: 'next' | 'prev') => {
    if (!deck || targetIndex < 0 || targetIndex >= deck.slides.length) return;
    setSelectedId(deck.slides[targetIndex].id);
    setMotionDirection(direction);
    setMotionSequence((value) => value + 1);
    setEditVisible(false);
  };

  const goPreviousSlide = () => goToSlide(selectedIndex - 1, 'prev');
  const goNextSlide = () => goToSlide(selectedIndex + 1, 'next');

  const replaySlideMotion = () => {
    setMotionDirection('replay');
    setMotionSequence((value) => value + 1);
  };

  const selectTheme = (style: Api.PPT.ThemeId) => {
    updateSettings('style', style);
    if (deck) {
      setDeck({ ...deck, theme: style });
      setMotionDirection('replay');
      setMotionSequence((value) => value + 1);
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!deck?.slides.length || editVisible || generating) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToSlide(selectedIndex - 1, 'prev');
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToSlide(selectedIndex + 1, 'next');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deck, editVisible, generating, selectedIndex]);

  const updateSelectedSlide = (
    updater: (slide: Api.PPT.Slide) => Api.PPT.Slide
  ) => {
    if (!deck || !selectedSlide) return;
    setDeck({
      ...deck,
      slides: deck.slides.map((slide) =>
        slide.id === selectedSlide.id ? updater(slide) : slide
      ),
    });
  };

  const openSlideEditor = () => {
    if (!selectedSlide) return;
    setEditDraft(cloneSlide(selectedSlide));
    setEditVisible(true);
  };

  const applySlideEdit = () => {
    if (!editDraft) return;
    updateSelectedSlide(() => ({
      ...editDraft,
      title: editDraft.title.trim() || '未命名页面',
      subtitle: editDraft.subtitle.trim(),
      bullets: editDraft.bullets.map((item) => item.trim()).filter(Boolean),
      items: editDraft.items
        .map((item) => ({
          title: item.title.trim(),
          description: item.description.trim(),
          value: item.value.trim(),
        }))
        .filter((item) => item.title || item.description || item.value),
      speakerNotes: editDraft.speakerNotes.trim(),
    }));
    setEditVisible(false);
  };

  const addSlide = () => {
    const currentDeck = deck ?? { ...EMPTY_DECK, title: settings.title || 'AI 生成演示' };
    const id = nextSlideId(currentDeck.slides);
    const newSlide: Api.PPT.Slide = {
      id,
      type: 'content',
      title: '新的内容页',
      subtitle: '',
      bullets: ['核心要点一', '核心要点二', '核心要点三'],
      items: [],
      speakerNotes: '',
    };
    const insertAt =
      selectedIndex >= 0 ? selectedIndex + 1 : currentDeck.slides.length;
    const slides = [...currentDeck.slides];
    slides.splice(insertAt, 0, newSlide);
    setDeck({ ...currentDeck, slides });
    setSelectedId(id);
    setEditDraft(cloneSlide(newSlide));
    setEditVisible(true);
  };

  const duplicateSlide = () => {
    if (!deck || !selectedSlide) return;
    const id = nextSlideId(deck.slides);
    const copy = { ...cloneSlide(selectedSlide), id, title: `${selectedSlide.title}（副本）` };
    const slides = [...deck.slides];
    slides.splice(Math.max(selectedIndex + 1, 0), 0, copy);
    setDeck({ ...deck, slides });
    setSelectedId(id);
  };

  const moveSlide = (direction: -1 | 1) => {
    if (!deck || selectedIndex < 0) return;
    const target = selectedIndex + direction;
    if (target < 0 || target >= deck.slides.length) return;
    const slides = [...deck.slides];
    [slides[selectedIndex], slides[target]] = [slides[target], slides[selectedIndex]];
    setDeck({ ...deck, slides });
  };

  const deleteSlide = () => {
    if (!deck || selectedIndex < 0) return;
    const slides = deck.slides.filter((_, index) => index !== selectedIndex);
    setDeck({ ...deck, slides });
    const next = slides[Math.min(selectedIndex, slides.length - 1)];
    setSelectedId(next?.id ?? '');
  };

  const handleExport = async () => {
    if (!deck?.slides.length) {
      Toast.warning('请先生成演示文稿');
      return;
    }
    setExporting(true);
    try {
      const filename = await exportDeckToPPTX(deck);
      Toast.success(`${filename} 已导出`);
    } catch (error) {
      Toast.error(`PPTX 导出失败：${errorMessage(error)}`);
    } finally {
      setExporting(false);
    }
  };

  const clearWorkspace = () => {
    Modal.confirm({
      title: '清空当前 PPT 工作区？',
      content: '源内容、生成参数和当前演示文稿都会从本机移除。',
      okText: '确认清空',
      cancelText: '取消',
      onOk: () => {
        setSourceText('');
        setSourceName('');
        setSourceMeta(null);
        setSourceFile(null);
        setSettings({ ...DEFAULT_SETTINGS });
        setDeck(null);
        setSelectedId('');
        setEditVisible(false);
        clearSnapshot();
        Toast.success('工作区已清空');
      },
    });
  };

  const styleOptions = useMemo(
    () =>
      PPT_THEME_OPTIONS.map((option) => ({
        ...option,
        preview: PPT_THEMES[option.value].palette,
      })),
    []
  );

  return (
    <div
      className="ppt-page"
      style={
        {
          '--ppt-accent': activeTheme.palette.primary,
        } as React.CSSProperties
      }
    >
      <header className="ppt-header">
        <div className="ppt-header__brand">
          <div className="ppt-brand-mark">
            <span>P</span>
            <small>AI</small>
          </div>
          <div>
            <div className="ppt-header__title-row">
              <h1>PPT制作</h1>
              <span>PRESENTATION STUDIO</span>
            </div>
            <p>上传参考资料或写下主题，由 AI 完成结构、文案和整套幻灯片设计。</p>
          </div>
        </div>
        <div className="ppt-header__actions">
          <Tag color="green" size="small">
            自动保存到本机
          </Tag>
          <Button icon={<IconRefresh />} onClick={clearWorkspace}>
            清空
          </Button>
          <Button
            icon={<IconDownload />}
            type="primary"
            loading={exporting}
            disabled={!deck?.slides.length}
            onClick={handleExport}
          >
            导出 PPTX
          </Button>
        </div>
      </header>

      <div className="ppt-workspace">
        <aside className="ppt-builder">
          <section className="ppt-builder-section">
            <div className="ppt-section-head">
              <div>
                <span className="ppt-step-index">01</span>
                <div>
                  <strong>提供内容</strong>
                  <small>上传资料，或者直接写下来</small>
                </div>
              </div>
              {sourceText ? (
                <span className="ppt-char-count">
                  {Array.from(sourceText.replace(/\s/g, '')).length.toLocaleString()} 字
                </span>
              ) : null}
            </div>

            <Upload
              action="#"
              accept=".pdf,.docx,.doc,.txt,.md,.png,.jpg,.jpeg,.webp,.bmp"
              showUploadList={false}
              beforeUpload={selectSourceFile}
              disabled={fileBusy || generating}
            >
              <div className={`ppt-upload-zone ${sourceFile || sourceText ? 'has-source' : ''}`}>
                {fileBusy ? (
                  <>
                    <Spin size="small" />
                    <strong>{fileStage || '正在处理文件'}</strong>
                    <span>请稍候，正在把资料转换为可生成 PPT 的内容</span>
                  </>
                ) : sourceFile || sourceMeta || sourceName ? (
                  <>
                    <IconFile size="extra-large" />
                    <strong>{sourceName || sourceFile?.name}</strong>
                    <span>
                      {sourceMeta
                        ? `${sourceMeta.format.toUpperCase()} · ${sourceMeta.charCount.toLocaleString()} 字${sourceMeta.pages ? ` · ${sourceMeta.pages} 页` : ''}`
                        : '点击可重新选择文件'}
                    </span>
                  </>
                ) : (
                  <>
                    <IconUpload size="extra-large" />
                    <strong>上传 PDF、Word、MD、TXT 或图片</strong>
                    <span>AI 会先提炼文档，再生成结构化演示</span>
                  </>
                )}
              </div>
            </Upload>
            {fileBusy ? (
              <Progress
                percent={
                  ocrProgress > 0
                    ? ocrProgress
                    : fileStage.includes('上传')
                      ? uploadProgress
                      : 45
                }
                showInfo={false}
                strokeWidth={5}
              />
            ) : null}

            <div className="ppt-source-editor">
              <div className="ppt-source-editor__head">
                <span>资料正文 / 你的想法</span>
                {sourceText ? (
                  <button type="button" onClick={() => setSourceText('')}>
                    清空文本
                  </button>
                ) : null}
              </div>
              <TextArea
                ref={sourceRef as React.Ref<HTMLTextAreaElement>}
                value={sourceText}
                onChange={setSourceText}
                placeholder="粘贴报告、方案、文章，或者直接写：我要做一个关于……的汇报，重点包括……"
                autosize={{ minRows: 7, maxRows: 15 }}
              />
            </div>
          </section>

          <section className="ppt-builder-section">
            <div className="ppt-section-head">
              <div>
                <span className="ppt-step-index">02</span>
                <div>
                  <strong>设定演示</strong>
                  <small>告诉 AI 主题、听众和风格</small>
                </div>
              </div>
            </div>
            <div className="ppt-form-grid">
              <Field label="演示标题">
                <Input
                  value={settings.title}
                  onChange={(value) => updateSettings('title', value)}
                  placeholder="例如：2027 年度产品规划"
                />
              </Field>
              <Field label="演示主题 / 核心目的">
                <Input
                  value={settings.topic}
                  onChange={(value) => updateSettings('topic', value)}
                  placeholder="例如：向管理层汇报增长策略"
                />
              </Field>
              <Field label="目标听众">
                <Input
                  value={settings.audience}
                  onChange={(value) => updateSettings('audience', value)}
                  placeholder="例如：公司管理层、客户、投资人或学生"
                />
              </Field>
              <Field label="语言">
                <Select<string>
                  value="简体中文"
                  optionList={[{ value: '简体中文', label: '简体中文' }]}
                  onChange={() => undefined}
                  style={{ width: '100%' }}
                />
              </Field>
              <Field label="补充要求">
                <TextArea
                  value={settings.requirements}
                  onChange={(value) => updateSettings('requirements', value)}
                  placeholder="例如：突出三组关键数据，最后给出未来 90 天行动计划，风格简洁有力。"
                  autosize={{ minRows: 3, maxRows: 7 }}
                />
              </Field>
            </div>

            <div className="ppt-theme-picker">
              <span className="ppt-field-label">视觉主题</span>
              <div className="ppt-theme-grid">
                {styleOptions.map((option) => (
                  <button
                    type="button"
                    key={option.value}
                    className={settings.style === option.value ? 'is-active' : ''}
                    onClick={() => selectTheme(option.value)}
                    title={option.description}
                  >
                    <span
                      className="ppt-theme-swatch"
                      style={{
                        background: option.preview.bg,
                        borderColor: option.preview.border,
                      }}
                    >
                      <i style={{ background: option.preview.primary }} />
                      <i style={{ background: option.preview.accent }} />
                      <i style={{ background: option.preview.soft }} />
                    </span>
                    <span>{option.label}</span>
                  </button>
                ))}
              </div>
              <p className="ppt-theme-description">
                {PPT_THEMES[settings.style].description}
              </p>
            </div>
          </section>

          <div className="ppt-builder-submit">
            <Button
              block
              size="large"
              type="primary"
              loading={generating}
              disabled={fileBusy}
              onClick={handleGenerate}
            >
              {generating
                ? 'AI 正在策划结构与页面…'
                : deck?.slides.length
                  ? '重新生成整套 PPT'
                  : 'AI 一键生成 PPT'}
            </Button>
            <AiEntitlementHint
              className="ppt-ai-entitlement"
              feature="AI PPT 制作"
              featureKey="pptAiRequired"
              note="当前不占用合同审计、拍照策划或视频策划的免费 AI 次数。"
            />
            <p>AI 生成的是可编辑初稿，导出后可在 PowerPoint / WPS 中继续调整。</p>
          </div>
        </aside>

        <main className="ppt-stage">
          {generating ? (
            <div className="ppt-generating-state">
              <div className="ppt-generating-orbit">
                <span>AI</span>
                <i />
                <i />
              </div>
              <h2>正在把内容变成一套演示</h2>
              <p>提炼核心观点、安排叙事顺序、匹配页面类型并生成演讲备注。</p>
              <div className="ppt-generating-steps">
                <Tag color="blue">理解资料</Tag>
                <Tag color="cyan">构建大纲</Tag>
                <Tag color="green">设计页面</Tag>
              </div>
            </div>
          ) : !deck?.slides.length ? (
            <div className="ppt-empty-stage">
              <div className="ppt-empty-visual" aria-hidden="true">
                <div className="ppt-empty-slide ppt-empty-slide--back">
                  <span />
                  <i />
                  <i />
                </div>
                <div className="ppt-empty-slide ppt-empty-slide--mid">
                  <span />
                  <i />
                  <i />
                </div>
                <div className="ppt-empty-slide ppt-empty-slide--front">
                  <small>AI PRESENTATION</small>
                  <strong>把想法变成<br />有说服力的演示</strong>
                  <em />
                </div>
              </div>
              <h2>从资料或一句话开始</h2>
              <p>左侧上传 PDF、Word、Markdown、图片，或者直接输入演示主题。</p>
              <div className="ppt-empty-steps">
                <div>
                  <span>1</span>
                  <strong>提供资料</strong>
                  <small>上传或直接书写</small>
                </div>
                <b />
                <div>
                  <span>2</span>
                  <strong>AI 生成</strong>
                  <small>结构、文案、版式</small>
                </div>
                <b />
                <div>
                  <span>3</span>
                  <strong>编辑导出</strong>
                  <small>下载可编辑 PPTX</small>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="ppt-deck-toolbar">
                <div className="ppt-deck-summary">
                  <span
                    className="ppt-deck-dot"
                    style={{ background: activeTheme.palette.primary }}
                  />
                  <div>
                    <strong>{deck.title}</strong>
                    <span>
                      {deck.slides.length} 页 · {activeTheme.label}
                    </span>
                  </div>
                </div>
                <div className="ppt-deck-actions">
                  <Select<Api.PPT.ThemeId>
                    size="small"
                    value={deck.theme}
                    optionList={PPT_THEME_OPTIONS.map(({ value, label }) => ({
                      value,
                      label,
                    }))}
                    onChange={(value) => selectTheme(value as Api.PPT.ThemeId)}
                    style={{ width: 118 }}
                  />
                  <Button icon={<IconPlus />} onClick={addSlide}>
                    新增页
                  </Button>
                  <Button icon={<IconEdit />} onClick={openSlideEditor} disabled={!selectedSlide}>
                    编辑本页
                  </Button>
                  <Button
                    icon={<IconArrowUp />}
                    disabled={selectedIndex <= 0}
                    onClick={() => moveSlide(-1)}
                  />
                  <Button
                    icon={<IconArrowDown />}
                    disabled={selectedIndex < 0 || selectedIndex >= deck.slides.length - 1}
                    onClick={() => moveSlide(1)}
                  />
                  <Popconfirm
                    title="删除当前幻灯片？"
                    content="删除后可在本机自动保存记录中保留当前版本，但无法在此撤销。"
                    okType="danger"
                    onConfirm={deleteSlide}
                  >
                    <Button type="danger" theme="borderless" icon={<IconDelete />} />
                  </Popconfirm>
                </div>
              </div>

              <div className="ppt-stage-body">
                <aside className="ppt-filmstrip">
                  <div className="ppt-filmstrip__head">
                    <strong>幻灯片</strong>
                    <span>{deck.slides.length} 页</span>
                  </div>
                  <div className="ppt-filmstrip__list">
                    {deck.slides.map((slide, index) => (
                      <button
                        type="button"
                        key={slide.id}
                        className={selectedId === slide.id ? 'is-active' : ''}
                        onClick={() => selectSlide(slide.id)}
                      >
                        <span className="ppt-filmstrip__index">{index + 1}</span>
                        <div className="ppt-filmstrip__thumb">
                          <SlideCanvas slide={slide} index={index} deck={deck} compact />
                        </div>
                        <span className="ppt-filmstrip__title">{slide.title}</span>
                      </button>
                    ))}
                  </div>
                </aside>

                <section className="ppt-canvas-area">
                  {selectedSlide ? (
                    <>
                      <div className="ppt-canvas-meta">
                        <div className="ppt-canvas-navigation">
                          <Button
                            size="small"
                            theme="borderless"
                            icon={<IconArrowLeft />}
                            disabled={selectedIndex <= 0}
                            onClick={goPreviousSlide}
                          />
                          <Tag size="small" color="blue">
                            {slideTypeLabel(selectedSlide.type)}
                          </Tag>
                          <span>
                            第 {selectedIndex + 1} / {deck.slides.length} 页
                          </span>
                          <Button
                            size="small"
                            theme="borderless"
                            icon={<IconArrowRight />}
                            disabled={selectedIndex >= deck.slides.length - 1}
                            onClick={goNextSlide}
                          />
                          <Button
                            size="small"
                            theme="borderless"
                            icon={<IconRefresh />}
                            onClick={replaySlideMotion}
                          >
                            重播动效
                          </Button>
                        </div>
                        <div>
                          <Button size="small" theme="borderless" onClick={duplicateSlide}>
                            复制本页
                          </Button>
                          <Button size="small" theme="borderless" icon={<IconEdit />} onClick={openSlideEditor}>
                            编辑
                          </Button>
                        </div>
                      </div>
                      <div className="ppt-canvas-stage">
                        <button
                          type="button"
                          className="ppt-canvas-arrow ppt-canvas-arrow--prev"
                          onClick={goPreviousSlide}
                          disabled={selectedIndex <= 0}
                          aria-label="上一页"
                        >
                          <IconArrowLeft />
                        </button>
                        <div className="ppt-canvas-frame">
                          <SlideCanvas
                            key={`${selectedSlide.id}-${motionSequence}`}
                            slide={selectedSlide}
                            index={selectedIndex}
                            deck={deck}
                            motion={motionDirection}
                          />
                        </div>
                        <button
                          type="button"
                          className="ppt-canvas-arrow ppt-canvas-arrow--next"
                          onClick={goNextSlide}
                          disabled={selectedIndex >= deck.slides.length - 1}
                          aria-label="下一页"
                        >
                          <IconArrowRight />
                        </button>
                      </div>
                      <div className="ppt-notes-card">
                        <div>
                          <strong>演讲备注</strong>
                          <span>导出 PPTX 时会写入演讲者备注</span>
                        </div>
                        <p>
                          {selectedSlide.speakerNotes ||
                            '这一页还没有演讲备注，点击“编辑本页”补充讲解提示。'}
                        </p>
                      </div>
                    </>
                  ) : (
                    <Empty title="选择一页开始编辑" />
                  )}
                </section>
              </div>
            </>
          )}
        </main>
      </div>

      <SideSheet
        title="编辑当前幻灯片"
        visible={editVisible}
        onCancel={() => setEditVisible(false)}
        width={560}
        footer={
          <div className="ppt-sheet-footer">
            <Button onClick={() => setEditVisible(false)}>取消</Button>
            <Button type="primary" onClick={applySlideEdit}>
              应用修改
            </Button>
          </div>
        }
      >
        {editDraft ? (
          <div className="ppt-edit-form">
            <Field label="页面类型">
              <Select<Api.PPT.SlideType>
                value={editDraft.type}
                optionList={SLIDE_TYPES}
                onChange={(value) =>
                  setEditDraft((current) =>
                    current ? { ...current, type: value as Api.PPT.SlideType } : current
                  )
                }
                style={{ width: '100%' }}
              />
            </Field>
            <Field label="页面标题">
              <Input
                value={editDraft.title}
                onChange={(value) =>
                  setEditDraft((current) => (current ? { ...current, title: value } : current))
                }
              />
            </Field>
            <Field label="副标题">
              <TextArea
                value={editDraft.subtitle}
                onChange={(value) =>
                  setEditDraft((current) =>
                    current ? { ...current, subtitle: value } : current
                  )
                }
                autosize={{ minRows: 2, maxRows: 4 }}
              />
            </Field>
            <Field label="要点内容（每行一条）">
              <TextArea
                value={editDraft.bullets.join('\n')}
                onChange={(value) =>
                  setEditDraft((current) =>
                    current
                      ? {
                          ...current,
                          bullets: value.split('\n'),
                        }
                      : current
                  )
                }
                placeholder="每个要点单独一行"
                autosize={{ minRows: 5, maxRows: 10 }}
              />
            </Field>
            <div className="ppt-edit-items">
              <div className="ppt-edit-items__head">
                <div>
                  <strong>卡片 / 数据 / 时间线条目</strong>
                  <span>用于卡片、指标和时间线类型页面</span>
                </div>
                <Button
                  size="small"
                  icon={<IconPlus />}
                  onClick={() =>
                    setEditDraft((current) =>
                      current
                        ? {
                            ...current,
                            items: [
                              ...current.items,
                              { title: '新条目', description: '', value: '' },
                            ],
                          }
                        : current
                    )
                  }
                >
                  添加条目
                </Button>
              </div>
              {editDraft.items.length === 0 ? (
                <div className="ppt-edit-items__empty">暂无条目，可按需添加。</div>
              ) : (
                editDraft.items.map((item, itemIndex) => (
                  <div className="ppt-edit-item-card" key={itemIndex}>
                    <div className="ppt-edit-item-card__top">
                      <strong>条目 {itemIndex + 1}</strong>
                      <Button
                        size="small"
                        theme="borderless"
                        type="danger"
                        icon={<IconDelete />}
                        onClick={() =>
                          setEditDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  items: current.items.filter((_, index) => index !== itemIndex),
                                }
                              : current
                          )
                        }
                      />
                    </div>
                    <div className="ppt-edit-item-grid">
                      <Input
                        value={item.title}
                        placeholder="小标题"
                        onChange={(value) =>
                          setEditDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  items: current.items.map((entry, index) =>
                                    index === itemIndex ? { ...entry, title: value } : entry
                                  ),
                                }
                              : current
                          )
                        }
                      />
                      <Input
                        value={item.value}
                        placeholder="数值 / 阶段（可选）"
                        onChange={(value) =>
                          setEditDraft((current) =>
                            current
                              ? {
                                  ...current,
                                  items: current.items.map((entry, index) =>
                                    index === itemIndex ? { ...entry, value: value } : entry
                                  ),
                                }
                              : current
                          )
                        }
                      />
                    </div>
                    <TextArea
                      value={item.description}
                      placeholder="说明文字"
                      onChange={(value) =>
                        setEditDraft((current) =>
                          current
                            ? {
                                ...current,
                                items: current.items.map((entry, index) =>
                                  index === itemIndex ? { ...entry, description: value } : entry
                                ),
                              }
                            : current
                        )
                      }
                      autosize={{ minRows: 2, maxRows: 4 }}
                    />
                  </div>
                ))
              )}
            </div>
            <Field label="演讲者备注">
              <TextArea
                value={editDraft.speakerNotes}
                onChange={(value) =>
                  setEditDraft((current) =>
                    current ? { ...current, speakerNotes: value } : current
                  )
                }
                placeholder="写下这一页的讲解提示、过渡语或需要强调的数据。"
                autosize={{ minRows: 4, maxRows: 8 }}
              />
            </Field>
          </div>
        ) : null}
      </SideSheet>
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <label className="ppt-field">
    <span>{label}</span>
    {children}
  </label>
);

const SlideCanvas: React.FC<{
  slide: Api.PPT.Slide;
  index: number;
  deck: Api.PPT.Deck;
  compact?: boolean;
  motion?: 'next' | 'prev' | 'replay' | null;
}> = ({ slide, index, deck, compact, motion }) => {
  const theme = getPPTTheme(deck.theme);
  const palette = theme.palette;
  const bullets = slide.bullets.filter(Boolean);
  const items = slide.items.filter((item) => item.title || item.description || item.value);
  const style = {
    '--ppt-bg': palette.bg,
    '--ppt-surface': palette.surface,
    '--ppt-soft': palette.soft,
    '--ppt-text': palette.text,
    '--ppt-muted': palette.muted,
    '--ppt-primary': palette.primary,
    '--ppt-secondary': palette.secondary,
    '--ppt-accent': palette.accent,
    '--ppt-border': palette.border,
    '--ppt-on-primary': palette.onPrimary,
  } as React.CSSProperties;

  return (
    <div
      data-theme={deck.theme}
      className={`ppt-canvas ppt-canvas--${slide.type} ${theme.dark ? 'is-dark' : ''} ${
        compact ? 'is-compact' : ''
      } ${motion ? `ppt-motion-${motion} is-motion-active` : ''}`}
      style={style}
    >
      {slide.type === 'cover' ? (
        <>
          <div className="ppt-cover-rail" />
          <div className="ppt-cover-panel">
            <span>P</span>
            <small>{deck.keywords[0] || 'AI'}</small>
          </div>
          <div className="ppt-cover-content">
            <small className="ppt-kicker">PRESENTATION</small>
            <h2>{slide.title || deck.title}</h2>
            <i className="ppt-title-line" />
            <p>{slide.subtitle || deck.subtitle}</p>
            <div className="ppt-cover-tags">
              {(bullets.length ? bullets : deck.keywords).slice(0, 4).map((keyword) => (
                <span key={keyword}>{keyword}</span>
              ))}
            </div>
          </div>
          <footer>{deck.title}</footer>
        </>
      ) : null}

      {slide.type === 'agenda' ? (
        <>
          <SlideHeader slide={slide} index={index} deck={deck} />
          <div
            className="ppt-agenda-grid"
            style={{ gridTemplateColumns: bullets.length > 2 ? 'repeat(2, 1fr)' : '1fr' }}
          >
            {(bullets.length ? bullets : fallbackBullets(slide)).map((bullet, bulletIndex) => (
              <div className="ppt-agenda-card" key={`${bullet}-${bulletIndex}`}>
                <b>{String(bulletIndex + 1).padStart(2, '0')}</b>
                <span>{bullet}</span>
              </div>
            ))}
          </div>
          <SlideFooter deck={deck} index={index} />
        </>
      ) : null}

      {slide.type === 'section' ? (
        <>
          <div className="ppt-section-number">
            {String(index + 1).padStart(2, '0')}
          </div>
          <div className="ppt-section-content">
            <i />
            <h2>{slide.title}</h2>
            <p>{slide.subtitle || deck.title}</p>
          </div>
          <footer>{deck.title}</footer>
        </>
      ) : null}

      {slide.type === 'content' ? (
        <>
          <SlideHeader slide={slide} index={index} deck={deck} />
          <div className="ppt-bullet-list">
            {(bullets.length ? bullets : fallbackBullets(slide)).slice(0, 6).map((bullet, bulletIndex) => (
              <div className="ppt-bullet-row" key={`${bullet}-${bulletIndex}`}>
                <b>{bulletIndex + 1}</b>
                <p>{bullet}</p>
              </div>
            ))}
          </div>
          <SlideFooter deck={deck} index={index} />
        </>
      ) : null}

      {slide.type === 'cards' || slide.type === 'metrics' ? (
        <>
          <SlideHeader slide={slide} index={index} deck={deck} />
          <div
            className={`ppt-card-grid ${slide.type === 'metrics' ? 'is-metrics' : ''}`}
            data-count={Math.min(items.length || bullets.length, 6)}
          >
            {(items.length ? items : fallbackBullets(slide).map((bullet, bulletIndex) => ({
              title: bullet,
              description: '',
              value: String(bulletIndex + 1).padStart(2, '0'),
            }))).slice(0, 6).map((item, itemIndex) => (
              <div className="ppt-info-card" key={`${item.title}-${itemIndex}`}>
                <i />
                {slide.type === 'metrics' ? (
                  <>
                    <strong>{item.value || '—'}</strong>
                    <b>{item.title}</b>
                    <p>{item.description}</p>
                  </>
                ) : (
                  <>
                    <small>{String(itemIndex + 1).padStart(2, '0')}</small>
                    <b>{item.title}</b>
                    <p>{item.description}</p>
                  </>
                )}
              </div>
            ))}
          </div>
          <SlideFooter deck={deck} index={index} />
        </>
      ) : null}

      {slide.type === 'timeline' ? (
        <>
          <SlideHeader slide={slide} index={index} deck={deck} />
          <div className="ppt-timeline">
            <div className="ppt-timeline-line" />
            {(items.length ? items : fallbackBullets(slide).map((bullet, bulletIndex) => ({
              title: bullet,
              description: '',
              value: String(bulletIndex + 1),
            }))).slice(0, 5).map((item, itemIndex) => (
              <div className="ppt-timeline-step" key={`${item.title}-${itemIndex}`}>
                <b>{item.value || itemIndex + 1}</b>
                <i />
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.description}</p>
                </div>
              </div>
            ))}
          </div>
          <SlideFooter deck={deck} index={index} />
        </>
      ) : null}

      {slide.type === 'quote' ? (
        <>
          <div className="ppt-quote-rail" />
          <span className="ppt-quote-mark">“</span>
          <blockquote>{slide.title}</blockquote>
          <i className="ppt-quote-line" />
          <p>{slide.subtitle}</p>
          <footer>{deck.title} · {index + 1}</footer>
        </>
      ) : null}

      {slide.type === 'closing' ? (
        <>
          <i className="ppt-closing-line" />
          <h2>{slide.title || '谢谢聆听'}</h2>
          <p>{slide.subtitle || deck.title}</p>
          <small>THANK YOU</small>
        </>
      ) : null}
    </div>
  );
};

const SlideHeader: React.FC<{
  slide: Api.PPT.Slide;
  index: number;
  deck: Api.PPT.Deck;
}> = ({ slide, index }) => (
  <header className="ppt-slide-header">
    <div>
      <small>{slide.type.toUpperCase()}</small>
      <h2>{slide.title}</h2>
      <i />
    </div>
    {slide.subtitle ? <p>{slide.subtitle}</p> : <span>{String(index + 1).padStart(2, '0')}</span>}
  </header>
);

const SlideFooter: React.FC<{ deck: Api.PPT.Deck; index: number }> = ({ deck, index }) => (
  <footer className="ppt-slide-footer">
    <span>{deck.title}</span>
    <span>{String(index + 1).padStart(2, '0')}</span>
  </footer>
);

function fallbackBullets(slide: Api.PPT.Slide) {
  const bullets = slide.bullets.filter(Boolean);
  if (bullets.length) return bullets;
  return slide.items
    .map((item) => [item.title, item.description].filter(Boolean).join('：'))
    .filter(Boolean);
}

function slideTypeLabel(type: Api.PPT.SlideType) {
  return SLIDE_TYPES.find((item) => item.value === type)?.label ?? '内容页';
}

function cloneSlide(slide: Api.PPT.Slide): Api.PPT.Slide {
  return {
    ...slide,
    bullets: [...slide.bullets],
    items: slide.items.map((item) => ({ ...item })),
  };
}

function nextSlideId(slides: Api.PPT.Slide[]) {
  const max = slides.reduce((value, slide) => {
    const match = /^s(\d+)$/.exec(slide.id);
    return Math.max(value, match ? Number(match[1]) : 0);
  }, 0);
  return `s${max + 1}`;
}

function extensionOf(name: string) {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

function errorText(error: unknown, fallback: string) {
  if (!error) return fallback;
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || fallback;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : errorText(error, '操作失败');
}

function isOCRImportError(error: unknown) {
  const message = errorText(error, '').toLowerCase();
  return message.includes('ocr') || message.includes('没有可直接提取的文字');
}

function snapshotKey() {
  const token = getToken();
  if (!token) return null;
  try {
    const payload = JwtHelper.decode(token.replace(/^Bearer\s+/i, ''));
    const userId = payload.userId ?? payload.sub;
    return userId ? `fishdream:ppt-generator:v1:${String(userId)}` : null;
  } catch {
    return null;
  }
}

function loadSnapshot(): PPTSnapshot | null {
  const key = snapshotKey();
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<PPTSnapshot>;
    if (data.version !== 1) return null;
    return {
      version: 1,
      sourceText: typeof data.sourceText === 'string' ? data.sourceText : '',
      sourceName: typeof data.sourceName === 'string' ? data.sourceName : '',
      settings: normalizeSettings(data.settings),
      deck: data.deck?.slides ? data.deck : null,
      selectedId: data.selectedId || data.deck?.slides?.[0]?.id || '',
    };
  } catch {
    return null;
  }
}

function normalizeSettings(value: unknown): PPTGenerationSettings {
  const source =
    value && typeof value === 'object'
      ? (value as Partial<PPTGenerationSettings>)
      : {};
  const style = Object.prototype.hasOwnProperty.call(PPT_THEMES, source.style ?? '')
    ? (source.style as Api.PPT.ThemeId)
    : DEFAULT_SETTINGS.style;
  return {
    title: typeof source.title === 'string' ? source.title : '',
    topic: typeof source.topic === 'string' ? source.topic : '',
    audience: typeof source.audience === 'string' ? source.audience : '',
    style,
    requirements: typeof source.requirements === 'string' ? source.requirements : '',
  };
}

function saveSnapshot(snapshot: PPTSnapshot) {
  const key = snapshotKey();
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // 本地存储满载不影响当前编辑，导出 PPTX 仍可正常使用。
  }
}

function clearSnapshot() {
  const key = snapshotKey();
  if (key) localStorage.removeItem(key);
}

export default PPTGenerator;
