import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Input,
  Modal,
  Popover,
  Popconfirm,
  Tag,
  TextArea,
  Toast,
} from '@douyinfe/semi-ui';
import {
  IconAlignCenter,
  IconAlignJustify,
  IconAlignLeft,
  IconAlignRight,
  IconArticle,
  IconBold,
  IconClear,
  IconCode,
  IconCodeStroked,
  IconCopy,
  IconDelete,
  IconFillStroked,
  IconFont,
  IconFontColor,
  IconGridSquare,
  IconHistory,
  IconImage,
  IconItalic,
  IconLink,
  IconList,
  IconMinus,
  IconOrderedList,
  IconPlus,
  IconQuote,
  IconRefresh,
  IconStrikeThrough,
  IconText,
  IconUnderline,
  IconUnlink,
  IconUpload,
} from '@douyinfe/semi-icons';
import { nanoid } from 'nanoid';
import {
  createWechatDraft,
  deleteWechatDraft,
  deleteWechatGeneration,
  fetchWechatAssets,
  fetchWechatDraft,
  fetchWechatDrafts,
  fetchWechatGeneration,
  fetchWechatGenerations,
  generateWechatArticle,
  updateWechatDraft,
  uploadWechatAsset,
} from '@/api/WechatArticle';
import { compressImageFile } from '@/pages/Gadgets/imageTools';
import { AiEntitlementHint } from '@/components/MembershipEntitlement';
import {
  buildWechatClipboardPayload,
  selectElementContents,
  writeWechatClipboard,
} from './clipboard';
import {
  ARTICLE_TONES,
  MOCK_ASSET_WARNING,
  emptyRichArticleDoc,
  isArticleTheme,
  normalizeGeneratedArticle,
  validateRichArticleForCopy,
  type RichArticleDoc,
} from './schema';
import {
  DEFAULT_WECHAT_STORY_CONFIG,
  WECHAT_STORY_PRESETS,
  WECHAT_THEME_OPTIONS,
  buildWechatThemeCss,
  buildWechatThemeMotionCss,
  getWechatTheme,
  parseWechatThemeConfig,
  serializeWechatThemeConfig,
  type WechatStoryConfig,
} from './themes';
import {
  blocksToEditorHtml,
  buildEditorImageHtml,
  mockImagePlaceholder,
  normalizeRichEditorHtml,
  renderRichArticleHtml,
  renderStoryRichArticleHtml,
} from './render';
import {
  DEFAULT_EDITOR_TOOLBAR_STATE,
  FONT_FAMILY_OPTIONS,
  FONT_SIZE_OPTIONS,
  HIGHLIGHT_COLOR_PRESETS,
  TEXT_COLOR_PRESETS,
  buildEditorTableHtml,
  editorToolbarStatesEqual,
  escapeEditorText,
  findClosestEditorBlock,
  fontFamilyCss,
  getTopLevelEditorBlock,
  normalizeLinkHref,
  readEditorToolbarState,
  type EditorAlignment,
  type EditorToolbarState,
} from './editorTools';
import './wechat-article.scss';

type Asset = Api.WechatArticle.Asset;
type Tone = Api.WechatArticle.Tone;
type ImageAlign = 'left' | 'center' | 'right';
type DraftSummary = Api.WechatArticle.DraftSummary;
type GenerationSummary = Api.WechatArticle.GenerationSummary;
type DraftSaveState =
  | 'loading'
  | 'idle'
  | 'dirty'
  | 'saving'
  | 'saved'
  | 'error';

const IMAGE_COMPRESS_BYTES = 950 * 1024;
const DRAFT_STORAGE_KEY = 'yumeng.wechat-article.current-draft';
const DRAFT_AUTOSAVE_DELAY = 800;
type StoryColorKey = 'primary' | 'accent' | 'page' | 'text';
const STORY_COLOR_FIELDS: Array<{
  key: StoryColorKey;
  label: string;
  hint: string;
}> = [
  { key: 'primary', label: '主色', hint: '标题、引用线与装饰' },
  { key: 'accent', label: '辅助色', hint: '分割线菱形与点缀' },
  { key: 'page', label: '背景色', hint: '文章底色与留白' },
  { key: 'text', label: '文字色', hint: '标题与重点文字' },
];
const STORY_RADIUS_OPTIONS = [0, 4, 8, 12, 16] as const;

const WechatArticlePage: React.FC = () => {
  const [article, setArticle] = useState<RichArticleDoc>(() =>
    emptyRichArticleDoc('minimal')
  );
  const [topic, setTopic] = useState('');
  const [outline, setOutline] = useState('');
  const [tone, setTone] = useState<Tone>('friendly');
  const [generatingMode, setGeneratingMode] = useState<
    'replace' | 'append' | null
  >(null);
  const [generationNotice, setGenerationNotice] = useState<{
    mock?: boolean;
    cached?: boolean;
    notice?: string;
  } | null>(null);
  const [assetLoadError, setAssetLoadError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [assetModalVisible, setAssetModalVisible] = useState(false);
  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [assetCaption, setAssetCaption] = useState('');
  const [assetAlign, setAssetAlign] = useState<ImageAlign>('center');
  const [copying, setCopying] = useState(false);
  const [copyStage, setCopyStage] = useState('');
  const [copyError, setCopyError] = useState('');
  const [manualCopyHtml, setManualCopyHtml] = useState('');
  const [manualCopyVisible, setManualCopyVisible] = useState(false);
  const [toolbarState, setToolbarState] = useState<EditorToolbarState>(
    () => ({ ...DEFAULT_EDITOR_TOOLBAR_STATE })
  );
  const [linkModalVisible, setLinkModalVisible] = useState(false);
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkText, setLinkText] = useState('');
  const [linkExisting, setLinkExisting] = useState(false);
  const [tableModalVisible, setTableModalVisible] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const [tableHeader, setTableHeader] = useState(true);
  const [persistenceReady, setPersistenceReady] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [draftSaveState, setDraftSaveState] =
    useState<DraftSaveState>('loading');
  const [draftSavedAt, setDraftSavedAt] = useState('');
  const [draftSaveError, setDraftSaveError] = useState('');
  const [historyModalVisible, setHistoryModalVisible] = useState(false);
  const [historyTab, setHistoryTab] = useState<
    'drafts' | 'generations'
  >('drafts');
  const [draftList, setDraftList] = useState<DraftSummary[]>([]);
  const [generationList, setGenerationList] = useState<
    GenerationSummary[]
  >([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyBusyId, setHistoryBusyId] = useState('');

  const articleRef = useRef(article);
  const editorRef = useRef<HTMLDivElement>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);
  const manualCopyRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const localUrlsRef = useRef<string[]>([]);
  const draftIdRef = useRef<string | null>(null);
  const persistenceReadyRef = useRef(false);
  const savingDraftRef = useRef(false);
  const queuedDraftRef = useRef<{
    payload: Api.WechatArticle.DraftPayload;
    signature: string;
  } | null>(null);
  const lastSavedSignatureRef = useRef('');
  const topicRef = useRef(topic);
  const outlineRef = useRef(outline);
  const toneRef = useRef(tone);

  const setActiveDraft = (value: string | null) => {
    draftIdRef.current = value;
    setDraftId(value);
    try {
      if (value) {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, value);
      } else {
        window.localStorage.removeItem(DRAFT_STORAGE_KEY);
      }
    } catch {
      // Local storage may be unavailable in private browsing; backend remains authoritative.
    }
  };

  const buildDraftPayload =
    (): Api.WechatArticle.DraftPayload => ({
      title: articleRef.current.title,
      html: articleRef.current.html,
      theme: articleRef.current.theme,
      themeConfig: articleRef.current.themeConfig,
      topic: topicRef.current,
      outline: outlineRef.current,
      tone: toneRef.current,
    });

  const saveDraftPayload = async (
    payload: Api.WechatArticle.DraftPayload,
    signature: string
  ): Promise<void> => {
    if (!persistenceReadyRef.current) return;
    if (savingDraftRef.current) {
      queuedDraftRef.current = { payload, signature };
      return;
    }
    const isEmpty =
      !payload.title.trim() &&
      !editorHasContent(payload.html) &&
      !payload.topic.trim() &&
      !payload.outline.trim();
    if (!draftIdRef.current && isEmpty) {
      lastSavedSignatureRef.current = signature;
      setDraftSaveState('idle');
      return;
    }

    savingDraftRef.current = true;
    setDraftSaveState('saving');
    setDraftSaveError('');
    try {
      const response = draftIdRef.current
        ? await updateWechatDraft(draftIdRef.current, payload)
        : await createWechatDraft(payload);
      if (!response.data) {
        const status = (
          response.error as
            | { response?: { status?: number } }
            | undefined
        )?.response?.status;
        if (draftIdRef.current && status === 404) {
          setActiveDraft(null);
          queuedDraftRef.current = { payload, signature };
          return;
        }
        throw response.error || new Error('草稿保存失败');
      }
      const saved = response.data;
      setActiveDraft(saved.draftId);
      lastSavedSignatureRef.current = signature;
      setDraftSavedAt(saved.updatedAt);
      setDraftSaveState('saved');
      setDraftSaveError('');
    } catch (error) {
      setDraftSaveState('error');
      setDraftSaveError(
        apiErrorText(error, '草稿保存失败，请检查网络后重试')
      );
    } finally {
      savingDraftRef.current = false;
      const queued = queuedDraftRef.current;
      queuedDraftRef.current = null;
      if (queued && queued.signature !== lastSavedSignatureRef.current) {
        void saveDraftPayload(queued.payload, queued.signature);
      }
    }
  };

  const persistCurrentDraftNow = async () => {
    if (!persistenceReadyRef.current) return;
    const payload = buildDraftPayload();
    const signature = draftPayloadSignature(payload);
    if (signature === lastSavedSignatureRef.current) return;
    await saveDraftPayload(payload, signature);
  };

  useEffect(() => {
    articleRef.current = article;
  }, [article]);

  useEffect(() => {
    topicRef.current = topic;
  }, [topic]);

  useEffect(() => {
    outlineRef.current = outline;
  }, [outline]);

  useEffect(() => {
    toneRef.current = tone;
  }, [tone]);

  useEffect(() => {
    const handleSelectionChange = () => {
      const editor = editorRef.current;
      const selection = window.getSelection();
      if (
        !editor ||
        !selection?.anchorNode ||
        !editor.contains(selection.anchorNode)
      ) {
        return;
      }
      const next = readEditorToolbarState(editor);
      setToolbarState((previous) =>
        editorToolbarStatesEqual(previous, next) ? previous : next
      );
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, []);

  const assets = useMemo(
    () => sortAssets(Object.values(article.assets)),
    [article.assets]
  );
  const selectableAssets = useMemo(
    () =>
      assets.filter(
        (asset) => asset.status === 'uploaded' || asset.status === 'mock'
      ),
    [assets]
  );
  const hasMockAsset = assets.some((asset) => asset.status === 'mock');
  const activeTheme = getWechatTheme(article.theme, article.themeConfig);
  const storyConfig = useMemo(
    () => parseWechatThemeConfig(article.themeConfig),
    [article.themeConfig]
  );
  const activeStoryPreset = serializeWechatThemeConfig(storyConfig);
  const updateStoryConfig = (
    patch: Partial<WechatStoryConfig>
  ) => {
    setArticle((previous) => ({
      ...previous,
      themeConfig: serializeWechatThemeConfig({
        ...parseWechatThemeConfig(previous.themeConfig),
        ...patch,
      }),
    }));
  };
  const selectedAsset = article.assets[selectedAssetId];
  const selectedAssetSelectable =
    selectedAsset?.status === 'uploaded' || selectedAsset?.status === 'mock';

  const previewCss = useMemo(
    () =>
      [
        buildWechatThemeCss(
          article.theme,
          '.wa-article-preview .wx-official-article',
          article.themeConfig
        ),
        buildWechatThemeMotionCss(
          article.theme,
          '.wa-article-preview .wx-official-article',
          article.themeConfig
        ),
      ].join('\n'),
    [article.theme, article.themeConfig]
  );
  const editorCss = useMemo(
    () =>
      [
        buildWechatThemeCss(
          article.theme,
          '.wa-rich-editor',
          article.themeConfig
        ),
        buildWechatThemeMotionCss(
          article.theme,
          '.wa-rich-editor',
          article.themeConfig
        ),
      ].join('\n'),
    [article.theme, article.themeConfig]
  );
  const previewHtml = useMemo(
    () =>
      article.theme === 'gradient'
        ? renderStoryRichArticleHtml(article.title, article.html)
        : renderRichArticleHtml(article.title, article.html),
    [article.title, article.html, article.theme]
  );
  const isPreviewEmpty =
    !article.title.trim() && !editorHasContent(article.html);
  const wordCount = editorWordCount(article.html);

  useEffect(() => {
    let alive = true;
    const loadWorkspace = async () => {
      setDraftSaveState('loading');
      const [assetOutcome, draftOutcome] = await Promise.allSettled([
        fetchWechatAssets(),
        fetchWechatDrafts(),
      ]);
      if (!alive) return;

      const mergedAssets: Record<string, Asset> = {
        ...articleRef.current.assets,
      };
      if (assetOutcome.status === 'fulfilled') {
        const { data, error } = assetOutcome.value;
        if (data) {
          setAssetLoadError('');
          data.assets.forEach((item) => {
            const existing = mergedAssets[item.assetId];
            mergedAssets[item.assetId] = {
              id: item.assetId,
              filename: item.filename,
              wxUrl: item.wxUrl,
              width: item.width,
              height: item.height,
              status: item.status,
              createdAt: item.createdAt,
              ...(existing?.localUrl
                ? { localUrl: existing.localUrl }
                : {}),
            };
          });
        } else {
          setAssetLoadError(
            apiErrorText(error, '素材库加载失败，可继续上传新素材')
          );
        }
      } else {
        setAssetLoadError(
          apiErrorText(
            assetOutcome.reason,
            '素材库加载失败，可继续上传新素材'
          )
        );
      }

      let restoredDraft: Api.WechatArticle.DraftDetail | null = null;
      let draftLoadError = '';
      if (draftOutcome.status === 'fulfilled') {
        const { data, error } = draftOutcome.value;
        if (data?.drafts.length) {
          let storedDraftId = '';
          try {
            storedDraftId =
              window.localStorage.getItem(DRAFT_STORAGE_KEY) || '';
          } catch {
            storedDraftId = '';
          }
          const selected =
            data.drafts.find(
              (item) => item.draftId === storedDraftId
            ) || data.drafts[0];
          try {
            const detailResponse = await fetchWechatDraft(
              selected.draftId
            );
            if (detailResponse.data) {
              restoredDraft = detailResponse.data;
            } else {
              draftLoadError = apiErrorText(
                detailResponse.error,
                '草稿内容加载失败'
              );
            }
          } catch (detailError) {
            draftLoadError = apiErrorText(
              detailError,
              '草稿内容加载失败'
            );
          }
        } else if (error) {
          draftLoadError = apiErrorText(error, '草稿记录加载失败');
        }
      } else {
        draftLoadError = apiErrorText(
          draftOutcome.reason,
          '草稿记录加载失败'
        );
      }
      if (!alive) return;

      if (restoredDraft) {
        const restoredTheme = isArticleTheme(restoredDraft.theme)
          ? restoredDraft.theme
          : 'minimal';
        const restoredTone = normalizeToneValue(restoredDraft.tone);
        const hydratedHtml = hydrateDraftHtml(
          restoredDraft.html,
          mergedAssets
        );
        const next: RichArticleDoc = {
          title: restoredDraft.title || '',
          html: hydratedHtml,
          assets: mergedAssets,
          theme: restoredTheme,
          themeConfig: restoredDraft.themeConfig || '',
        };
        articleRef.current = next;
        setArticle(next);
        if (editorRef.current) {
          editorRef.current.innerHTML = hydratedHtml;
        }
        topicRef.current = restoredDraft.topic || '';
        outlineRef.current = restoredDraft.outline || '';
        toneRef.current = restoredTone;
        setTopic(restoredDraft.topic || '');
        setOutline(restoredDraft.outline || '');
        setTone(restoredTone);
        setActiveDraft(restoredDraft.draftId);
        lastSavedSignatureRef.current = draftPayloadSignature({
          title: next.title,
          html: next.html,
          theme: next.theme,
          themeConfig: next.themeConfig,
          topic: restoredDraft.topic || '',
          outline: restoredDraft.outline || '',
          tone: restoredTone,
        });
        setDraftSavedAt(restoredDraft.updatedAt);
        setDraftSaveState('saved');
        setDraftSaveError('');
      } else {
        const next: RichArticleDoc = {
          ...articleRef.current,
          assets: mergedAssets,
        };
        articleRef.current = next;
        setArticle(next);
        setActiveDraft(null);
        topicRef.current = '';
        outlineRef.current = '';
        toneRef.current = 'friendly';
        setTopic('');
        setOutline('');
        setTone('friendly');
        lastSavedSignatureRef.current = draftPayloadSignature({
          title: next.title,
          html: next.html,
          theme: next.theme,
          themeConfig: next.themeConfig,
          topic: '',
          outline: '',
          tone: 'friendly',
        });
        setDraftSavedAt('');
        setDraftSaveError(draftLoadError);
        setDraftSaveState(draftLoadError ? 'error' : 'idle');
      }

      persistenceReadyRef.current = true;
      setPersistenceReady(true);
    };
    void loadWorkspace();
    return () => {
      alive = false;
      localUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      localUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    if (!persistenceReady) return;
    const payload: Api.WechatArticle.DraftPayload = {
      title: article.title,
      html: article.html,
      theme: article.theme,
      themeConfig: article.themeConfig,
      topic,
      outline,
      tone,
    };
    const signature = draftPayloadSignature(payload);
    if (signature === lastSavedSignatureRef.current) return;
    setDraftSaveState('dirty');
    const timer = window.setTimeout(() => {
      void saveDraftPayload(payload, signature);
    }, DRAFT_AUTOSAVE_DELAY);
    return () => window.clearTimeout(timer);
  }, [
    article.title,
    article.html,
    article.theme,
    article.themeConfig,
    topic,
    outline,
    tone,
    persistenceReady,
  ]);

  useEffect(() => {
    const flushOnHide = () => {
      if (document.visibilityState === 'hidden') {
        void persistCurrentDraftNow();
      }
    };
    document.addEventListener('visibilitychange', flushOnHide);
    return () => {
      document.removeEventListener('visibilitychange', flushOnHide);
    };
  }, [persistenceReady]);

  const commitArticle = (
    next: RichArticleDoc,
    syncEditorDom = false,
    caretAtEnd = false
  ) => {
    articleRef.current = next;
    setArticle(next);
    if (syncEditorDom && editorRef.current) {
      editorRef.current.innerHTML = next.html;
      if (caretAtEnd) {
        placeCaretAtEnd(editorRef.current);
      }
    }
  };

  const refreshToolbarState = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const next = readEditorToolbarState(editor);
    setToolbarState((previous) =>
      editorToolbarStatesEqual(previous, next) ? previous : next
    );
  };

  const saveEditorSelection = () => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (!editor || !selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (editor.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const restoreEditorSelection = () => {
    const editor = editorRef.current;
    const range = savedRangeRef.current;
    const selection = window.getSelection();
    if (!editor || !range || !selection) return false;
    if (!editor.contains(range.commonAncestorContainer)) return false;
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  };

  const focusEditorWithSelection = () => {
    const editor = editorRef.current;
    if (!editor) return null;
    const selection = window.getSelection();
    if (!selection) return null;
    const insideBeforeFocus =
      selection.rangeCount > 0 &&
      editor.contains(selection.getRangeAt(0).commonAncestorContainer);
    if (!insideBeforeFocus) {
      restoreEditorSelection();
    }
    try {
      editor.focus({ preventScroll: true });
    } catch {
      editor.focus();
    }
    if (
      (!selection.anchorNode || !editor.contains(selection.anchorNode)) &&
      savedRangeRef.current
    ) {
      restoreEditorSelection();
    }
    return selection;
  };

  const getCurrentEditorRange = () => {
    const editor = editorRef.current;
    const selection = focusEditorWithSelection();
    if (!editor || !selection || selection.rangeCount === 0) return null;
    const range = selection.getRangeAt(0);
    if (!editor.contains(range.commonAncestorContainer)) return null;
    return range;
  };

  const syncEditorState = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const normalized = normalizeRichEditorHtml(editor.innerHTML);
    const next = { ...articleRef.current, html: normalized };
    articleRef.current = next;
    setArticle(next);
    refreshToolbarState();
  };

  const handleEditorInput = () => {
    syncEditorState();
  };

  const handleEditorFocus = () => {
    saveEditorSelection();
    try {
      document.execCommand('defaultParagraphSeparator', false, 'p');
      document.execCommand('styleWithCSS', false, 'false');
    } catch {
      // Older browsers ignore this command; canonical HTML normalization still
      // converts their div paragraphs into styled paragraphs.
    }
    refreshToolbarState();
  };

  const handleEditorPaste = (
    event: React.ClipboardEvent<HTMLDivElement>
  ) => {
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain');
    if (!text) return;
    document.execCommand('insertText', false, text);
    syncEditorState();
  };

  const handleEditorKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>
  ) => {
    if (event.key !== 'Tab') return;
    const editor = editorRef.current;
    const selection = window.getSelection();
    if (
      !editor ||
      !selection?.anchorNode ||
      !editor.contains(selection.anchorNode)
    ) {
      return;
    }
    const anchorElement =
      selection.anchorNode.nodeType === Node.ELEMENT_NODE
        ? (selection.anchorNode as Element)
        : selection.anchorNode.parentElement;
    const cell = anchorElement?.closest('td, th') as
      | HTMLTableCellElement
      | null;
    if (!cell) return;
    const table = cell.closest('table');
    if (!table) return;
    event.preventDefault();

    const cells = Array.from(table.querySelectorAll('th, td'));
    const currentIndex = cells.indexOf(cell);
    if (event.shiftKey) {
      if (currentIndex > 0) {
        placeCaretInElement(cells[currentIndex - 1] as HTMLElement);
        saveEditorSelection();
      }
      return;
    }
    if (currentIndex >= 0 && currentIndex < cells.length - 1) {
      placeCaretInElement(cells[currentIndex + 1] as HTMLElement);
      saveEditorSelection();
      return;
    }

    const columnCount = Math.max(
      1,
      ...Array.from(table.rows).map((row) => row.cells.length)
    );
    const newRow = document.createElement('tr');
    for (let column = 0; column < columnCount; column += 1) {
      const newCell = document.createElement('td');
      newCell.innerHTML = '<br>';
      newRow.appendChild(newCell);
    }
    const tbody = table.tBodies[0] || table.createTBody();
    tbody.appendChild(newRow);
    const firstCell = newRow.cells[0] as HTMLElement;
    placeCaretInElement(firstCell);
    syncEditorState();
    saveEditorSelection();
  };

  const handleToolbarMouseDown = (
    event: React.MouseEvent<HTMLDivElement>
  ) => {
    const target = event.target as HTMLElement;
    saveEditorSelection();
    if (target.closest('button')) {
      event.preventDefault();
    }
  };

  const applyEditorCommand = (command: string, value?: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    const selection = focusEditorWithSelection();
    if (!selection) return;
    try {
      document.execCommand('styleWithCSS', false, 'false');
      document.execCommand(command, false, value);
    } catch {
      // Ignore unsupported formatting commands in older browsers.
    }
    syncEditorState();
    saveEditorSelection();
  };

  const wrapSelectionWithInlineStyle = (
    styles: Record<string, string>,
    placeholder = '文字'
  ) => {
    const editor = editorRef.current;
    const selection = focusEditorWithSelection();
    if (!editor || !selection || selection.rangeCount === 0) return false;
    const range = selection.getRangeAt(0);
    if (!range.collapsed) {
      const startBlock = findClosestEditorBlock(editor, range.startContainer);
      const endBlock = findClosestEditorBlock(editor, range.endContainer);
      if (startBlock && endBlock && startBlock !== endBlock) {
        Toast.warning('请在同一段文字内选择');
        return false;
      }
    }

    const span = document.createElement('span');
    Object.entries(styles).forEach(([property, value]) => {
      span.style.setProperty(property, value);
    });
    if (range.collapsed) {
      span.textContent = placeholder;
      range.insertNode(span);
    } else {
      const fragment = range.extractContents();
      span.appendChild(fragment);
      range.insertNode(span);
    }

    const nextRange = document.createRange();
    if (range.collapsed) {
      nextRange.selectNodeContents(span);
    } else {
      nextRange.setStartAfter(span);
      nextRange.collapse(true);
    }
    selection.removeAllRanges();
    selection.addRange(nextRange);
    return true;
  };

  const applyInlineColor = (
    property: 'color' | 'backgroundColor',
    value: string
  ) => {
    const editor = editorRef.current;
    const selection = focusEditorWithSelection();
    if (!editor || !selection) return;
    let applied = false;
    try {
      document.execCommand('styleWithCSS', false, 'true');
      if (property === 'color') {
        applied = document.execCommand('foreColor', false, value);
      } else {
        applied =
          document.execCommand('hiliteColor', false, value) ||
          document.execCommand('backColor', false, value);
      }
    } catch {
      applied = false;
    } finally {
      try {
        document.execCommand('styleWithCSS', false, 'false');
      } catch {
        // Ignore legacy browser behavior.
      }
    }
    if (!applied) {
      wrapSelectionWithInlineStyle(
        {
          [property === 'color' ? 'color' : 'background-color']: value,
        },
        '文字'
      );
    }
    syncEditorState();
    saveEditorSelection();
  };

  const applyFontFamily = (value: string) => {
    const editor = editorRef.current;
    const selection = focusEditorWithSelection();
    if (!editor || !selection) return;
    const css = fontFamilyCss(value);
    try {
      document.execCommand('styleWithCSS', false, 'false');
      document.execCommand('fontName', false, css);
    } catch {
      // Fallback below.
    }

    const fontNodes = Array.from(editor.querySelectorAll('font'));
    if (fontNodes.length > 0) {
      fontNodes.forEach((font) => {
        const span = document.createElement('span');
        const existingStyle = font.getAttribute('style');
        if (existingStyle) span.setAttribute('style', existingStyle);
        span.style.fontFamily = css;
        while (font.firstChild) span.appendChild(font.firstChild);
        font.replaceWith(span);
      });
    } else {
      wrapSelectionWithInlineStyle({ 'font-family': css }, '文字');
    }
    try {
      document.execCommand('styleWithCSS', false, 'false');
    } catch {
      // Ignore legacy browser behavior.
    }
    syncEditorState();
    saveEditorSelection();
  };

  const applyFontSize = (value: string) => {
    const editor = editorRef.current;
    const selection = focusEditorWithSelection();
    if (!editor || !selection) return;
    const css = value === 'inherit' ? 'inherit' : `${value}px`;
    try {
      document.execCommand('styleWithCSS', false, 'false');
      document.execCommand('fontSize', false, '7');
    } catch {
      // Fallback below.
    }

    const fontNodes = Array.from(
      editor.querySelectorAll('font[size="7"]')
    );
    if (fontNodes.length > 0) {
      fontNodes.forEach((font) => {
        const span = document.createElement('span');
        const existingStyle = font.getAttribute('style');
        if (existingStyle) span.setAttribute('style', existingStyle);
        span.style.fontSize = css;
        while (font.firstChild) span.appendChild(font.firstChild);
        font.replaceWith(span);
      });
    } else {
      const markerNodes = Array.from(
        editor.querySelectorAll<HTMLElement>('[style*="font-size"]')
      ).filter((element) => /xxx-large/i.test(element.style.fontSize));
      if (markerNodes.length > 0) {
        markerNodes.forEach((element) => {
          element.style.fontSize = css;
        });
      } else {
        wrapSelectionWithInlineStyle({ 'font-size': css }, '文字');
      }
    }
    try {
      document.execCommand('styleWithCSS', false, 'false');
    } catch {
      // Ignore legacy browser behavior.
    }
    syncEditorState();
    saveEditorSelection();
  };

  const applyEditorAlignment = (align: EditorAlignment) => {
    const editor = editorRef.current;
    const selection = focusEditorWithSelection();
    if (!editor || !selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0).cloneRange();
    const candidates = Array.from(
      editor.querySelectorAll<HTMLElement>(
        'p, h2, h3, h4, blockquote, li, pre, th, td'
      )
    ).filter((element) => {
      try {
        return range.collapsed
          ? element.contains(range.startContainer)
          : range.intersectsNode(element);
      } catch {
        return false;
      }
    });
    if (candidates.length === 0) {
      const fallback = findClosestEditorBlock(editor, range.startContainer);
      if (fallback) candidates.push(fallback);
    }
    candidates.forEach((element) => {
      element.style.textAlign = align;
    });
    syncEditorState();
    saveEditorSelection();
  };

  const applyInlineCode = () => {
    const editor = editorRef.current;
    const selection = focusEditorWithSelection();
    if (!editor || !selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    const startBlock = findClosestEditorBlock(editor, range.startContainer);
    const endBlock = findClosestEditorBlock(editor, range.endContainer);
    const startElement =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? (range.startContainer as Element)
        : range.startContainer.parentElement;
    const existingCode = startElement?.closest('code');
    if (
      existingCode &&
      !existingCode.closest('pre') &&
      existingCode.contains(range.endContainer)
    ) {
      existingCode.replaceWith(...Array.from(existingCode.childNodes));
      syncEditorState();
      saveEditorSelection();
      return;
    }
    if (!range.collapsed && startBlock !== endBlock) {
      Toast.warning('行内代码请在同一段文字内选择');
      return;
    }

    const code = document.createElement('code');
    code.className = 'wx-inline-code';
    if (range.collapsed) {
      code.textContent = '代码';
      range.insertNode(code);
      const nextRange = document.createRange();
      nextRange.selectNodeContents(code);
      selection.removeAllRanges();
      selection.addRange(nextRange);
    } else {
      const fragment = range.extractContents();
      code.appendChild(fragment);
      range.insertNode(code);
      const nextRange = document.createRange();
      nextRange.setStartAfter(code);
      nextRange.collapse(true);
      selection.removeAllRanges();
      selection.addRange(nextRange);
    }
    syncEditorState();
    saveEditorSelection();
  };

  const focusNewEditorBlock = (editor: HTMLElement) => {
    const target = editor.querySelector<HTMLElement>(
      '[data-wx-focus="true"]'
    );
    if (!target) return;
    target.removeAttribute('data-wx-focus');
    const selection = window.getSelection();
    if (!selection) return;
    const range = document.createRange();
    range.selectNodeContents(target);
    if (!['CODE', 'TH', 'TD'].includes(target.tagName)) {
      range.collapse(false);
    }
    selection.removeAllRanges();
    selection.addRange(range);
    try {
      editor.focus({ preventScroll: true });
    } catch {
      editor.focus();
    }
  };

  const insertBlockEditorHtml = (html: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    const range = getCurrentEditorRange();
    if (!range) {
      editor.insertAdjacentHTML('beforeend', html);
      focusNewEditorBlock(editor);
      syncEditorState();
      saveEditorSelection();
      return;
    }
    const currentBlock = getTopLevelEditorBlock(
      editor,
      range.startContainer
    );
    const isEmptyBlock =
      currentBlock &&
      ['P', 'H2', 'H3', 'H4', 'BLOCKQUOTE'].includes(
        currentBlock.tagName
      ) &&
      !(currentBlock.textContent || '').trim() &&
      !currentBlock.querySelector('img, table, pre');
    if (isEmptyBlock && currentBlock) {
      currentBlock.insertAdjacentHTML('beforebegin', html);
      currentBlock.remove();
    } else if (currentBlock) {
      currentBlock.insertAdjacentHTML('afterend', html);
    } else {
      editor.insertAdjacentHTML('beforeend', html);
    }
    focusNewEditorBlock(editor);
    syncEditorState();
    saveEditorSelection();
  };

  const insertCodeBlock = () => {
    const editor = editorRef.current;
    const selection = focusEditorWithSelection();
    let selectedText = '';
    if (editor && selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0);
      selectedText = range.toString().replace(/\u00a0/g, ' ').trim();
      if (selectedText && !range.collapsed) {
        const startBlock = findClosestEditorBlock(
          editor,
          range.startContainer
        );
        const endBlock = findClosestEditorBlock(
          editor,
          range.endContainer
        );
        if (startBlock === endBlock) {
          range.deleteContents();
          range.collapse(true);
          selection.removeAllRanges();
          selection.addRange(range);
          savedRangeRef.current = range.cloneRange();
        }
      }
    }
    const text = selectedText || '// 在这里输入代码';
    insertBlockEditorHtml(
      `<pre class="wx-code-block"><code data-wx-focus="true">${escapeEditorText(
        text
      )}</code></pre><p class="wx-paragraph"><br></p>`
    );
  };

  const openLinkModal = () => {
    const editor = editorRef.current;
    saveEditorSelection();
    const selection = window.getSelection();
    let anchor: HTMLAnchorElement | null = null;
    let selectedText = '';
    if (
      editor &&
      selection?.rangeCount &&
      selection.anchorNode &&
      editor.contains(selection.anchorNode)
    ) {
      const range = selection.getRangeAt(0);
      selectedText = range.toString().trim();
      const anchorElement =
        selection.anchorNode.nodeType === Node.ELEMENT_NODE
          ? (selection.anchorNode as Element)
          : selection.anchorNode.parentElement;
      const found = anchorElement?.closest('a');
      if (found instanceof HTMLAnchorElement) anchor = found;
    }
    if (anchor) {
      setLinkUrl(anchor.getAttribute('href') || 'https://');
      setLinkText(anchor.textContent?.trim() || '');
      setLinkExisting(true);
    } else {
      setLinkUrl('https://');
      setLinkText(selectedText);
      setLinkExisting(false);
    }
    setLinkModalVisible(true);
  };

  const applyLinkFromModal = () => {
    const href = normalizeLinkHref(linkUrl, { allowBareDomain: true });
    if (!href) {
      Toast.warning('请输入有效的 http/https、邮箱或电话链接');
      return;
    }
    const editor = editorRef.current;
    const selection = focusEditorWithSelection();
    if (!editor || !selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    const startElement =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? (range.startContainer as Element)
        : range.startContainer.parentElement;
    const existingAnchor = startElement?.closest('a');
    const displayText =
      linkText.trim() || range.toString().trim() || href;

    if (
      linkExisting &&
      existingAnchor instanceof HTMLAnchorElement &&
      existingAnchor.contains(range.commonAncestorContainer)
    ) {
      existingAnchor.setAttribute('href', href);
      if (
        displayText &&
        (existingAnchor.textContent || '').trim() !== displayText
      ) {
        existingAnchor.textContent = displayText;
      }
      const after = document.createRange();
      after.setStartAfter(existingAnchor);
      after.collapse(true);
      selection.removeAllRanges();
      selection.addRange(after);
    } else if (
      !range.collapsed &&
      range.toString().trim() === displayText
    ) {
      document.execCommand('createLink', false, href);
    } else {
      range.deleteContents();
      const anchor = document.createElement('a');
      anchor.setAttribute('href', href);
      anchor.textContent = displayText;
      range.insertNode(anchor);
      const after = document.createRange();
      after.setStartAfter(anchor);
      after.collapse(true);
      selection.removeAllRanges();
      selection.addRange(after);
    }
    syncEditorState();
    saveEditorSelection();
    setLinkModalVisible(false);
    Toast.success('超链接已保存');
  };

  const removeExistingLink = () => {
    const selection = focusEditorWithSelection();
    if (!selection) return;
    document.execCommand('unlink');
    syncEditorState();
    saveEditorSelection();
    setLinkModalVisible(false);
    Toast.success('已移除超链接');
  };

  const openTableModal = () => {
    saveEditorSelection();
    setTableRows(3);
    setTableCols(3);
    setTableHeader(true);
    setTableModalVisible(true);
  };

  const insertEditorTable = () => {
    const rows = tableHeader
      ? Math.min(20, Math.max(2, Math.round(tableRows || 2)))
      : Math.min(20, Math.max(1, Math.round(tableRows || 1)));
    const columns = Math.min(10, Math.max(1, Math.round(tableCols || 1)));
    insertBlockEditorHtml(
      buildEditorTableHtml(rows, columns, tableHeader)
    );
    setTableModalVisible(false);
    Toast.success(`已插入 ${rows} × ${columns} 表格`);
  };

  const insertEditorHtml = (html: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    const selection = focusEditorWithSelection();
    let range = savedRangeRef.current;
    if (
      selection &&
      selection.rangeCount > 0 &&
      editor.contains(selection.getRangeAt(0).commonAncestorContainer)
    ) {
      range = selection.getRangeAt(0);
    }

    if (range && editor.contains(range.commonAncestorContainer)) {
      selection?.removeAllRanges();
      selection?.addRange(range);
      const inserted = document.execCommand('insertHTML', false, html);
      if (inserted) {
        savedRangeRef.current = null;
        syncEditorState();
        saveEditorSelection();
        return;
      }
    }

    editor.insertAdjacentHTML('beforeend', html);
    savedRangeRef.current = null;
    syncEditorState();
    saveEditorSelection();
  };

  const insertDivider = () => {
    insertBlockEditorHtml(
      '<section class="wx-divider"></section><p class="wx-paragraph" data-wx-focus="true"><br></p>'
    );
  };

  const openAssetModal = () => {
    saveEditorSelection();
    if (
      !selectedAssetId ||
      !selectableAssets.some((asset) => asset.id === selectedAssetId)
    ) {
      setSelectedAssetId(selectableAssets[0]?.id || '');
    }
    setAssetModalVisible(true);
  };

  const insertSelectedAsset = () => {
    const asset = articleRef.current.assets[selectedAssetId];
    if (
      !asset ||
      (asset.status !== 'uploaded' && asset.status !== 'mock')
    ) {
      Toast.warning('请选择已上传或模拟素材');
      return;
    }
    const imageHtml = buildEditorImageHtml(
      asset,
      assetCaption,
      assetAlign
    );
    insertEditorHtml(
      `${imageHtml}<p class="wx-paragraph"><br></p>`
    );
    setAssetModalVisible(false);
    setAssetCaption('');
    setAssetAlign('center');
    Toast.success('图片已插入正文');
  };

  const handleAssetFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      Toast.warning('请选择 JPG、PNG 或常见图片文件');
      return;
    }

    const tempId = `tmp_${nanoid(10)}`;
    const localUrl = URL.createObjectURL(file);
    localUrlsRef.current.push(localUrl);
    setArticle((previous) => ({
      ...previous,
      assets: {
        ...previous.assets,
        [tempId]: {
          id: tempId,
          filename: file.name,
          localUrl,
          status: 'uploading',
        },
      },
    }));
    setUploading(true);
    try {
      const prepared = await prepareUploadFile(file);
      const response = await uploadWechatAsset(prepared);
      if (!response.data) {
        throw new Error(
          apiErrorText(response.error, '素材上传失败，请稍后重试')
        );
      }
      const item = response.data;
      const uploadedAsset: Asset = {
        id: item.assetId,
        filename: item.filename,
        localUrl,
        wxUrl: item.wxUrl,
        width: item.width,
        height: item.height,
        status: item.status,
        createdAt: item.createdAt,
      };
      setArticle((previous) => {
        const nextAssets = {
          [item.assetId]: uploadedAsset,
          ...previous.assets,
        };
        delete nextAssets[tempId];
        return { ...previous, assets: nextAssets };
      });
      setSelectedAssetId(item.assetId);
      if (item.status === 'mock') {
        Toast.warning(MOCK_ASSET_WARNING);
      } else {
        Toast.success(`素材已上传：${item.filename}`);
      }
    } catch (error) {
      setArticle((previous) => {
        const existing = previous.assets[tempId];
        if (!existing) return previous;
        return {
          ...previous,
          assets: {
            ...previous.assets,
            [tempId]: { ...existing, status: 'failed' },
          },
        };
      });
      Toast.error(apiErrorText(error, '素材上传失败，请稍后重试'));
    } finally {
      setUploading(false);
    }
  };

  const generateArticle = async (mode: 'replace' | 'append') => {
    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      Toast.warning('请先输入文章主题');
      return;
    }
    setGeneratingMode(mode);
    setGenerationNotice(null);
    setCopyError('');
    try {
      const response = await generateWechatArticle({
        topic: cleanTopic,
        outline: outline.trim() || undefined,
        tone,
        theme: articleRef.current.theme,
      });
      if (!response.data) {
        throw new Error(
          apiErrorText(response.error, 'AI 生成失败，请稍后重试')
        );
      }
      const generated = normalizeGeneratedArticle(response.data);
      const generatedHtml = blocksToEditorHtml(
        generated.blocks,
        articleRef.current.assets
      );
      const current = articleRef.current;
      let next: RichArticleDoc;
      if (mode === 'append') {
        next = {
          ...current,
          title: current.title.trim()
            ? current.title
            : generated.title,
          html: normalizeRichEditorHtml(
            `${current.html || ''}${generatedHtml}`
          ),
          theme: generated.theme,
        };
      } else {
        next = {
          ...current,
          title: generated.title,
          html: normalizeRichEditorHtml(generatedHtml),
          theme: generated.theme,
        };
      }
      if (mode === 'replace') {
        await persistCurrentDraftNow();
        await waitForDraftSaveIdle();
        const currentHasContent =
          Boolean(current.title.trim()) ||
          editorHasContent(current.html);
        if (currentHasContent) {
          setActiveDraft(null);
        }
      }
      commitArticle(next, true, mode === 'append');
      void persistCurrentDraftNow();
      setGenerationNotice({
        mock: generated.mock,
        cached: generated.cached,
        notice: generated.notice,
      });
      if (generated.mock) {
        Toast.warning(
          generated.notice || '当前使用本地结构化示例生成'
        );
      } else if (generated.cached) {
        Toast.success('已复用之前生成的文章，未重复调用 AI');
      } else {
        Toast.success(
          mode === 'append'
            ? '已追加新的内容'
            : 'AI 文章生成完成，可直接在中间编辑'
        );
      }
    } catch (error) {
      Toast.error(apiErrorText(error, 'AI 生成失败，请稍后重试'));
    } finally {
      setGeneratingMode(null);
    }
  };

  const handleRegenerate = () => {
    if (
      !article.title.trim() &&
      !editorHasContent(article.html)
    ) {
      void generateArticle('replace');
      return;
    }
    Modal.confirm({
      title: '重新生成并覆盖当前内容？',
      content: '标题和正文会被新内容替换，素材库会保留。',
      okText: '重新生成',
      cancelText: '取消',
      onOk: () => generateArticle('replace'),
    });
  };

  const clearArticle = () => {
    const next: RichArticleDoc = {
      ...emptyRichArticleDoc(article.theme),
      themeConfig: article.themeConfig,
      assets: article.assets,
    };
    commitArticle(next, true);
    void persistCurrentDraftNow();
    savedRangeRef.current = null;
    setGenerationNotice(null);
    setCopyError('');
  };

  const getLatestArticle = () => {
    const editor = editorRef.current;
    if (!editor) return articleRef.current;
    const html = normalizeRichEditorHtml(editor.innerHTML);
    const latest = { ...articleRef.current, html };
    if (html !== articleRef.current.html) {
      articleRef.current = latest;
      setArticle(latest);
    }
    return latest;
  };

  const performCopy = async (docToCopy: RichArticleDoc) => {
    setCopying(true);
    setCopyError('');
    try {
      const payload = await buildWechatClipboardPayload(docToCopy, {
        onStage: setCopyStage,
      });
      setCopyStage('正在写入剪贴板…');
      const result = await writeWechatClipboard(
        payload.html,
        payload.plainText
      );
      if (result.ok) {
        const message = '正文已复制，直接去公众号粘贴即可';
        Toast.success(message);
        if (payload.warning) {
          Toast.warning(payload.warning);
        }
      } else {
        setManualCopyHtml(payload.html);
        setManualCopyVisible(true);
        setCopyError(
          result.error ||
            '浏览器限制了自动复制，请手动全选复制预览区内容。'
        );
      }
    } catch (error) {
      const message = apiErrorText(error, '复制失败，请稍后重试');
      setCopyError(message);
      Toast.error(message);
    } finally {
      setCopying(false);
      setCopyStage('');
    }
  };

  const handleCopy = () => {
    const latest = getLatestArticle();
    const validation = validateRichArticleForCopy(latest);
    if (validation.errors.length > 0) {
      const message = validation.errors[0];
      setCopyError(message);
      Toast.warning(message);
      return;
    }
    if (validation.hasMockAsset) {
      Modal.confirm({
        title: '模拟素材提示',
        content: `${MOCK_ASSET_WARNING}。是否仍然继续复制？`,
        okText: '仍然复制',
        cancelText: '取消',
        onOk: () => performCopy(latest),
      });
      return;
    }
    void performCopy(latest);
  };

  const selectManualCopy = () => {
    if (
      selectElementContents(manualCopyRef.current) &&
      manualCopyRef.current
    ) {
      manualCopyRef.current.focus();
      Toast.info('已全选内容，请按 Ctrl+C 或 ⌘C 复制');
    }
  };

  const waitForDraftSaveIdle = async () => {
    let attempts = 0;
    while (savingDraftRef.current && attempts < 40) {
      await new Promise((resolve) => window.setTimeout(resolve, 100));
      attempts += 1;
    }
  };

  const refreshHistoryLists = async () => {
    setHistoryLoading(true);
    setHistoryError('');
    const [draftsOutcome, generationsOutcome] =
      await Promise.allSettled([
        fetchWechatDrafts(),
        fetchWechatGenerations(),
      ]);
    const errors: string[] = [];
    if (draftsOutcome.status === 'fulfilled') {
      if (draftsOutcome.value.data) {
        setDraftList(draftsOutcome.value.data.drafts);
      } else {
        errors.push(
          apiErrorText(
            draftsOutcome.value.error,
            '草稿记录加载失败'
          )
        );
      }
    } else {
      errors.push(
        apiErrorText(draftsOutcome.reason, '草稿记录加载失败')
      );
    }
    if (generationsOutcome.status === 'fulfilled') {
      if (generationsOutcome.value.data) {
        setGenerationList(
          generationsOutcome.value.data.generations
        );
      } else {
        errors.push(
          apiErrorText(
            generationsOutcome.value.error,
            '生成记录加载失败'
          )
        );
      }
    } else {
      errors.push(
        apiErrorText(
          generationsOutcome.reason,
          '生成记录加载失败'
        )
      );
    }
    setHistoryError(errors.join('；'));
    setHistoryLoading(false);
  };

  const openHistoryModal = async (
    tab: 'drafts' | 'generations' = 'drafts'
  ) => {
    setHistoryTab(tab);
    setHistoryModalVisible(true);
    setHistoryLoading(true);
    setHistoryError('');
    await persistCurrentDraftNow();
    await waitForDraftSaveIdle();
    await refreshHistoryLists();
  };

  const restoreDraft = async (draft: DraftSummary) => {
    setHistoryBusyId(draft.draftId);
    setHistoryError('');
    try {
      const response = await fetchWechatDraft(draft.draftId);
      if (!response.data) {
        throw response.error || new Error('加载草稿失败');
      }
      const detail = response.data;
      const restoredTheme = isArticleTheme(detail.theme)
        ? detail.theme
        : 'minimal';
      const restoredTone = normalizeToneValue(detail.tone);
      const hydratedHtml = hydrateDraftHtml(
        detail.html,
        articleRef.current.assets
      );
      const next: RichArticleDoc = {
        title: detail.title || '',
        html: hydratedHtml,
        assets: articleRef.current.assets,
        theme: restoredTheme,
        themeConfig: detail.themeConfig || '',
      };
      topicRef.current = detail.topic || '';
      outlineRef.current = detail.outline || '';
      toneRef.current = restoredTone;
      setTopic(detail.topic || '');
      setOutline(detail.outline || '');
      setTone(restoredTone);
      commitArticle(next, true);
      setActiveDraft(detail.draftId);
      lastSavedSignatureRef.current = draftPayloadSignature({
        title: next.title,
        html: next.html,
        theme: next.theme,
        themeConfig: next.themeConfig,
        topic: detail.topic || '',
        outline: detail.outline || '',
        tone: restoredTone,
      });
      setDraftSavedAt(detail.updatedAt);
      setDraftSaveState('saved');
      setDraftSaveError('');
      setHistoryModalVisible(false);
      Toast.success('草稿已恢复');
    } catch (error) {
      const message = apiErrorText(error, '恢复草稿失败');
      setHistoryError(message);
      Toast.error(message);
    } finally {
      setHistoryBusyId('');
    }
  };

  const startNewDraft = async () => {
    setHistoryBusyId('new');
    try {
      await persistCurrentDraftNow();
      await waitForDraftSaveIdle();
      const next: RichArticleDoc = {
        ...emptyRichArticleDoc(articleRef.current.theme),
        themeConfig: articleRef.current.themeConfig,
        assets: articleRef.current.assets,
      };
      topicRef.current = '';
      outlineRef.current = '';
      commitArticle(next, true);
      savedRangeRef.current = null;
      setTopic('');
      setOutline('');
      setActiveDraft(null);
      lastSavedSignatureRef.current = draftPayloadSignature({
        title: '',
        html: '',
        theme: next.theme,
        themeConfig: next.themeConfig,
        topic: '',
        outline: '',
        tone: toneRef.current,
      });
      setDraftSavedAt('');
      setDraftSaveState('idle');
      setDraftSaveError('');
      setGenerationNotice(null);
      setHistoryModalVisible(false);
      Toast.success('已新建空白草稿，开始输入后会自动保存');
    } finally {
      setHistoryBusyId('');
    }
  };

  const deleteDraftRecord = (draft: DraftSummary) => {
    if (draft.draftId === draftIdRef.current) return;
    Modal.confirm({
      title: '删除这份草稿？',
      content: `“${draft.title || '未命名草稿'}”删除后无法恢复。`,
      okText: '删除',
      cancelText: '取消',
      onOk: async () => {
        setHistoryBusyId(draft.draftId);
        try {
          const response = await deleteWechatDraft(draft.draftId);
          if (response.error) throw response.error;
          setDraftList((previous) =>
            previous.filter(
              (item) => item.draftId !== draft.draftId
            )
          );
          Toast.success('草稿已删除');
        } catch (error) {
          Toast.error(apiErrorText(error, '删除草稿失败'));
        } finally {
          setHistoryBusyId('');
        }
      },
    });
  };

  const deleteGenerationRecord = (record: GenerationSummary) => {
    Modal.confirm({
      title: '删除这条生成记录？',
      content: `“${record.title}”删除后无法恢复。`,
      okText: '删除',
      cancelText: '取消',
      onOk: async () => {
        setHistoryBusyId(record.generationId);
        try {
          const response = await deleteWechatGeneration(
            record.generationId
          );
          if (response.error) throw response.error;
          setGenerationList((previous) =>
            previous.filter(
              (item) => item.generationId !== record.generationId
            )
          );
          Toast.success('生成记录已删除');
        } catch (error) {
          Toast.error(apiErrorText(error, '删除生成记录失败'));
        } finally {
          setHistoryBusyId('');
        }
      },
    });
  };

  const applyGenerationRecord = async (
    record: GenerationSummary,
    mode: 'replace' | 'append'
  ) => {
    setHistoryBusyId(record.generationId);
    setHistoryError('');
    try {
      const response = await fetchWechatGeneration(
        record.generationId
      );
      if (!response.data) {
        throw response.error || new Error('加载生成记录失败');
      }
      const detail = response.data;
      const generatedHtml = normalizeRichEditorHtml(
        blocksToEditorHtml(detail.blocks, articleRef.current.assets)
      );
      const apply = async () => {
        if (mode === 'replace') {
          await persistCurrentDraftNow();
          await waitForDraftSaveIdle();
          const currentHasContent =
            Boolean(articleRef.current.title.trim()) ||
            editorHasContent(articleRef.current.html);
          if (currentHasContent) {
            setActiveDraft(null);
          }
          const nextTheme = isArticleTheme(detail.theme)
            ? detail.theme
            : articleRef.current.theme;
          const nextTone = normalizeToneValue(detail.tone);
          topicRef.current = detail.topic || '';
          outlineRef.current = detail.outline || '';
          toneRef.current = nextTone;
          setTopic(detail.topic || '');
          setOutline(detail.outline || '');
          setTone(nextTone);
          commitArticle(
            {
              ...articleRef.current,
              title: detail.title || '',
              html: generatedHtml,
              theme: nextTheme,
            },
            true
          );
          setGenerationNotice({
            mock: detail.mock,
            cached: detail.cached,
            notice: '内容来自历史生成记录',
          });
          void persistCurrentDraftNow();
        } else {
          const current = articleRef.current;
          commitArticle(
            {
              ...current,
              title: current.title.trim()
                ? current.title
                : detail.title,
              html: normalizeRichEditorHtml(
                `${current.html || ''}${generatedHtml}`
              ),
              theme: isArticleTheme(detail.theme)
                ? detail.theme
                : current.theme,
            },
            true,
            true
          );
          void persistCurrentDraftNow();
        }
        setHistoryModalVisible(false);
        Toast.success(
          mode === 'replace'
            ? '生成记录已载入为新草稿'
            : '生成内容已追加到当前草稿'
        );
      };

      const hasCurrentContent =
        Boolean(articleRef.current.title.trim()) ||
        editorHasContent(articleRef.current.html);
      if (mode === 'replace' && hasCurrentContent) {
        Modal.confirm({
          title: '载入这条生成记录？',
          content:
            '当前草稿会先自动保存，生成内容将作为新草稿打开。',
          okText: '载入',
          cancelText: '取消',
          onOk: apply,
        });
      } else {
        await apply();
      }
    } catch (error) {
      const message = apiErrorText(error, '载入生成记录失败');
      setHistoryError(message);
      Toast.error(message);
    } finally {
      setHistoryBusyId('');
    }
  };

  return (
    <div className="wa-page">
      <style>{previewCss}</style>
      <style>{editorCss}</style>

      <header className="wa-header">
        <div className="wa-header__brand">
          <div className="wa-brand-mark">
            <IconArticle />
          </div>
          <div>
            <div className="wa-title-row">
              <h1>公众号 AI 排版</h1>
              <span>WECHAT ARTICLE STUDIO</span>
            </div>
            <p>
              AI 生成结构化文章 · 模板排版 · 微信素材上传 · 一键复制富文本
            </p>
          </div>
        </div>
        <div className="wa-header__actions">
          <span
            className={`wa-save-pill is-${draftSaveState}`}
            title={draftSaveError || '草稿自动保存到后台'}
          >
            {draftSaveStatusText(draftSaveState, draftSavedAt)}
          </span>
          <Button
            theme="borderless"
            type="tertiary"
            icon={<IconHistory />}
            disabled={!persistenceReady}
            onClick={() => void openHistoryModal('drafts')}
          >
            草稿与记录
          </Button>
          <Popconfirm
            title="清空当前文章？"
            content="标题和正文会清空，素材库会保留。"
            okText="清空"
            cancelText="取消"
            onConfirm={clearArticle}
          >
            <Button
              theme="borderless"
              type="tertiary"
              icon={<IconDelete />}
              disabled={copying || generatingMode !== null}
            >
              清空文章
            </Button>
          </Popconfirm>
          <Button
            theme="solid"
            type="primary"
            icon={<IconCopy />}
            loading={copying}
            onClick={handleCopy}
          >
            {copying ? copyStage || '正在复制…' : '复制到公众号'}
          </Button>
        </div>
      </header>

      <div className="wa-workspace">
        <aside className="wa-assistant-panel">
          <section className="wa-section">
            <div className="wa-section-head">
              <span className="wa-step-index">01</span>
              <div>
                <strong>AI 生成文章</strong>
                <small>生成结果会直接进入中间富文本编辑器</small>
              </div>
            </div>
            <div className="wa-field">
              <label htmlFor="wa-topic">文章主题</label>
              <Input
                id="wa-topic"
                value={topic}
                onChange={(value) => {
                  topicRef.current = value;
                  setTopic(value);
                }}
                onBlur={() => void persistCurrentDraftNow()}
                placeholder="例如：公众号运营如何用 AI 提升内容效率"
                maxLength={200}
                showClear
              />
            </div>
            <div className="wa-field">
              <label htmlFor="wa-outline">可选大纲</label>
              <TextArea
                id="wa-outline"
                value={outline}
                onChange={(value) => {
                  outlineRef.current = value;
                  setOutline(value);
                }}
                onBlur={() => void persistCurrentDraftNow()}
                placeholder="每行写一个要点，例如：&#10;为什么需要结构化内容&#10;三个可执行的排版方法"
                autosize={{ minRows: 3, maxRows: 7 }}
                maxCount={3000}
              />
            </div>
            <div className="wa-form-row">
              <label htmlFor="wa-tone">语气风格</label>
              <select
                id="wa-tone"
                className="wa-select"
                value={tone}
                onChange={(event) => {
                  const nextTone = event.target.value as Tone;
                  toneRef.current = nextTone;
                  setTone(nextTone);
                }}
                onBlur={() => void persistCurrentDraftNow()}
              >
                {ARTICLE_TONES.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="wa-ai-actions">
              {!article.html && !article.title ? (
                <Button
                  block
                  theme="solid"
                  type="primary"
                  icon={<IconRefresh />}
                  loading={generatingMode === 'replace'}
                  disabled={generatingMode !== null}
                  onClick={() => void generateArticle('replace')}
                >
                  AI 生成文章
                </Button>
              ) : (
                <>
                  <Button
                    theme="light"
                    type="primary"
                    icon={<IconRefresh />}
                    loading={generatingMode === 'replace'}
                    disabled={generatingMode !== null}
                    onClick={handleRegenerate}
                  >
                    重新生成
                  </Button>
                  <Button
                    theme="borderless"
                    type="tertiary"
                    icon={<IconPlus />}
                    loading={generatingMode === 'append'}
                    disabled={generatingMode !== null}
                    onClick={() => void generateArticle('append')}
                  >
                    追加内容
                  </Button>
                </>
              )}
            </div>
            <AiEntitlementHint
              className="wa-ai-entitlement"
              feature="公众号 AI 排版"
              featureKey="wechatArticleAiRequired"
              note="当前不占用合同审计、拍照策划或视频策划的免费 AI 次数。"
            />
            {generationNotice && (
              <div
                className={`wa-inline-notice ${
                  generationNotice.mock ? 'is-warning' : ''
                }`}
              >
                {generationNotice.notice ||
                  (generationNotice.cached
                    ? '已复用之前生成的相同主题内容，未重复调用 AI。'
                    : 'AI 内容已写入富文本编辑器，可直接修改。')}
              </div>
            )}
          </section>

          <section className="wa-section">
            <div className="wa-section-head wa-section-head--with-meta">
              <span className="wa-step-index">02</span>
              <div>
                <strong>主题模板</strong>
                <small>切换后编辑器与预览同步更新</small>
              </div>
              <span className="wa-section-meta">
                {WECHAT_THEME_OPTIONS.length} 套
              </span>
            </div>
            <div className="wa-theme-grid">
              {WECHAT_THEME_OPTIONS.map((theme) => {
                const previewTheme =
                  theme.id === 'gradient'
                    ? getWechatTheme('gradient', article.themeConfig)
                    : theme;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    className={`wa-theme-card ${
                      article.theme === theme.id ? 'is-active' : ''
                    }`}
                    onClick={() =>
                      setArticle((previous) => ({
                        ...previous,
                        theme: theme.id,
                      }))
                    }
                  >
                    <span
                      className="wa-theme-mini"
                      style={{
                        backgroundColor: previewTheme.colors.page,
                        borderColor: previewTheme.colors.border,
                      }}
                    >
                      <i
                        className="wa-theme-mini__title"
                        style={{
                          backgroundColor:
                            previewTheme.colors.title,
                        }}
                      />
                      <i
                        className="wa-theme-mini__mark"
                        style={{
                          backgroundColor:
                            previewTheme.colors.primary,
                        }}
                      />
                      <i
                        className="wa-theme-mini__line"
                        style={{
                          backgroundColor: previewTheme.colors.text,
                        }}
                      />
                      <i
                        className="wa-theme-mini__line is-short"
                        style={{
                          backgroundColor: previewTheme.colors.muted,
                        }}
                      />
                    </span>
                    <span className="wa-theme-swatches">
                      {previewTheme.swatches.map((color) => (
                        <i
                          key={color}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </span>
                    <strong>{theme.name}</strong>
                    <small>{theme.description}</small>
                  </button>
                );
              })}
            </div>
            {article.theme === 'gradient' && (
              <div className="wa-story-config">
                <div className="wa-story-config__head">
                  <div>
                    <strong>自定义随笔主题</strong>
                    <small>实时作用于编辑器、预览和复制结果</small>
                  </div>
                  <button
                    type="button"
                    className="wa-story-reset"
                    onClick={() =>
                      setArticle((previous) => ({
                        ...previous,
                        themeConfig: serializeWechatThemeConfig(
                          DEFAULT_WECHAT_STORY_CONFIG
                        ),
                      }))
                    }
                  >
                    恢复默认
                  </button>
                </div>
                <div
                  className="wa-story-presets"
                  aria-label="暖纸随笔预设配色"
                >
                  {WECHAT_STORY_PRESETS.map((preset) => {
                    const active =
                      activeStoryPreset ===
                      serializeWechatThemeConfig(preset.config);
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        className={`wa-story-preset ${
                          active ? 'is-active' : ''
                        }`}
                        aria-pressed={active}
                        onClick={() =>
                          updateStoryConfig(preset.config)
                        }
                      >
                        <i
                          style={{
                            backgroundColor: preset.config.primary,
                            boxShadow: `inset 0 0 0 5px ${preset.config.page}`,
                          }}
                        />
                        <span>{preset.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="wa-story-colors">
                  {STORY_COLOR_FIELDS.map((field) => (
                    <label
                      key={field.key}
                      className="wa-story-color"
                      title={field.hint}
                    >
                      <span>
                        <strong>{field.label}</strong>
                        <small>{field.hint}</small>
                      </span>
                      <span className="wa-story-color__input">
                        <input
                          type="color"
                          value={storyConfig[field.key]}
                          aria-label={`${field.label}颜色`}
                          onChange={(event) =>
                            updateStoryConfig({
                              [field.key]: event.target.value,
                            })
                          }
                        />
                        <code>{storyConfig[field.key]}</code>
                      </span>
                    </label>
                  ))}
                </div>
                <div className="wa-story-radius">
                  <div className="wa-story-radius__head">
                    <div>
                      <strong>圆角</strong>
                      <small>0 为直角，可自由减小或增加圆润度</small>
                    </div>
                    <output>{storyConfig.radius}px</output>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={16}
                    step={1}
                    value={storyConfig.radius}
                    aria-label="主题圆角"
                    onChange={(event) =>
                      updateStoryConfig({
                        radius: Number(event.target.value),
                      })
                    }
                  />
                  <div
                    className="wa-story-radius__options"
                    aria-label="快捷圆角"
                  >
                    {STORY_RADIUS_OPTIONS.map((radius) => (
                      <button
                        key={radius}
                        type="button"
                        className={
                          storyConfig.radius === radius
                            ? 'is-active'
                            : ''
                        }
                        aria-pressed={storyConfig.radius === radius}
                        onClick={() => updateStoryConfig({ radius })}
                      >
                        {radius === 0 ? '直角' : `${radius}px`}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="wa-story-motion-note">
                  <i aria-hidden="true">✦</i>
                  <p>
                    <strong>公众号小动效已开启</strong>
                    <span>
                      复制后标题星芒与分割线菱形使用内联 SVG
                      动效；若客户端不支持动画，会自动保留静态实色线条。
                    </span>
                  </p>
                </div>
              </div>
            )}
          </section>
        </aside>

        <section className="wa-editor-panel">
          <div className="wa-editor-panel__head">
            <div className="wa-section-head wa-section-head--with-meta">
              <span className="wa-step-index">03</span>
              <div>
                <strong>文章编辑</strong>
                <small>直接输入和编辑富文本，所见即所得</small>
              </div>
              <span className="wa-section-meta">
                约 {wordCount.toLocaleString()} 字
              </span>
            </div>
          </div>

          <div className="wa-editor-title-field">
            <label htmlFor="wa-title">文章标题</label>
            <Input
              id="wa-title"
              value={article.title}
              onChange={(value) =>
                setArticle((previous) => ({
                  ...previous,
                  title: value,
                }))
              }
              onBlur={() => void persistCurrentDraftNow()}
              placeholder="输入文章标题"
              maxLength={80}
              showClear
            />
          </div>

          <div
            className="wa-editor-toolbar"
            role="toolbar"
            aria-label="富文本工具栏"
            onMouseDown={handleToolbarMouseDown}
          >
            <div className="wa-format-row">
              <div className="wa-format-group">
                <FormatButton
                  label="一级小标题"
                  active={toolbarState.block === 'h2'}
                  onClick={() =>
                    applyEditorCommand('formatBlock', '<h2>')
                  }
                >
                  <span className="wa-format-glyph">H2</span>
                </FormatButton>
                <FormatButton
                  label="二级小标题"
                  active={toolbarState.block === 'h3'}
                  onClick={() =>
                    applyEditorCommand('formatBlock', '<h3>')
                  }
                >
                  <span className="wa-format-glyph">H3</span>
                </FormatButton>
                <FormatButton
                  label="正文段落"
                  active={toolbarState.block === 'p'}
                  onClick={() =>
                    applyEditorCommand('formatBlock', '<p>')
                  }
                >
                  <IconText />
                </FormatButton>
                <FormatButton
                  label="引用"
                  active={toolbarState.block === 'blockquote'}
                  onClick={() =>
                    applyEditorCommand('formatBlock', '<blockquote>')
                  }
                >
                  <IconQuote />
                </FormatButton>
              </div>
              <div className="wa-format-group">
                <FormatButton
                  label="加粗"
                  active={toolbarState.bold}
                  onClick={() => applyEditorCommand('bold')}
                >
                  <IconBold />
                </FormatButton>
                <FormatButton
                  label="斜体"
                  active={toolbarState.italic}
                  onClick={() => applyEditorCommand('italic')}
                >
                  <IconItalic />
                </FormatButton>
                <FormatButton
                  label="下划线"
                  active={toolbarState.underline}
                  onClick={() => applyEditorCommand('underline')}
                >
                  <IconUnderline />
                </FormatButton>
                <FormatButton
                  label="删除线"
                  active={toolbarState.strike}
                  onClick={() =>
                    applyEditorCommand('strikeThrough')
                  }
                >
                  <IconStrikeThrough />
                </FormatButton>
                <FormatButton
                  label="行内代码"
                  active={toolbarState.inlineCode}
                  onClick={applyInlineCode}
                >
                  <IconCode />
                </FormatButton>
                <FormatButton
                  label="代码块"
                  active={toolbarState.codeBlock}
                  onClick={insertCodeBlock}
                >
                  <IconCodeStroked />
                </FormatButton>
              </div>
              <div className="wa-format-group wa-format-group--selects">
                <label
                  className="wa-toolbar-select"
                  title="字体"
                >
                  <IconFont />
                  <select
                    aria-label="字体"
                    value={toolbarState.fontFamily}
                    onChange={(event) =>
                      applyFontFamily(event.target.value)
                    }
                  >
                    {FONT_FAMILY_OPTIONS.map((option) => (
                      <option
                        key={option.value}
                        value={option.value}
                      >
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label
                  className="wa-toolbar-select wa-toolbar-select--size"
                  title="字号"
                >
                  <IconText />
                  <select
                    aria-label="字号"
                    value={toolbarState.fontSize}
                    onChange={(event) =>
                      applyFontSize(event.target.value)
                    }
                  >
                    {FONT_SIZE_OPTIONS.map((option) => (
                      <option
                        key={option.value}
                        value={option.value}
                      >
                        {option.value === 'inherit'
                          ? option.label
                          : `${option.label}px`}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="wa-format-row wa-format-row--secondary">
              <div className="wa-format-group">
                <FormatButton
                  label="左对齐"
                  active={toolbarState.align === 'left'}
                  onClick={() => applyEditorAlignment('left')}
                >
                  <IconAlignLeft />
                </FormatButton>
                <FormatButton
                  label="居中"
                  active={toolbarState.align === 'center'}
                  onClick={() => applyEditorAlignment('center')}
                >
                  <IconAlignCenter />
                </FormatButton>
                <FormatButton
                  label="右对齐"
                  active={toolbarState.align === 'right'}
                  onClick={() => applyEditorAlignment('right')}
                >
                  <IconAlignRight />
                </FormatButton>
                <FormatButton
                  label="两端对齐"
                  active={toolbarState.align === 'justify'}
                  onClick={() => applyEditorAlignment('justify')}
                >
                  <IconAlignJustify />
                </FormatButton>
              </div>
              <div className="wa-format-group">
                <FormatButton
                  label="无序列表"
                  onClick={() =>
                    applyEditorCommand('insertUnorderedList')
                  }
                >
                  <IconList />
                </FormatButton>
                <FormatButton
                  label="有序列表"
                  onClick={() =>
                    applyEditorCommand('insertOrderedList')
                  }
                >
                  <IconOrderedList />
                </FormatButton>
                <FormatButton
                  label="插入或编辑超链接"
                  active={toolbarState.link}
                  onClick={openLinkModal}
                >
                  <IconLink />
                </FormatButton>
                <FormatButton
                  label="移除超链接"
                  disabled={!toolbarState.link}
                  onClick={() => applyEditorCommand('unlink')}
                >
                  <IconUnlink />
                </FormatButton>
                <FormatButton
                  label="插入表格"
                  onClick={openTableModal}
                >
                  <IconGridSquare />
                </FormatButton>
                <FormatButton
                  label="插入分割线"
                  onClick={insertDivider}
                >
                  <IconMinus />
                </FormatButton>
              </div>
              <div className="wa-format-group">
                <EditorColorTool
                  label="文字颜色"
                  icon={<IconFontColor />}
                  value={toolbarState.color}
                  presets={TEXT_COLOR_PRESETS}
                  resetLabel="恢复默认"
                  fallbackColor="#111827"
                  onBeforeOpen={saveEditorSelection}
                  onSelect={(color) =>
                    applyInlineColor('color', color)
                  }
                  onReset={() =>
                    applyInlineColor('color', 'inherit')
                  }
                />
                <EditorColorTool
                  label="文字背景色"
                  icon={<IconFillStroked />}
                  value={toolbarState.backgroundColor}
                  presets={HIGHLIGHT_COLOR_PRESETS}
                  resetLabel="清除背景"
                  fallbackColor="#fff3bf"
                  onBeforeOpen={saveEditorSelection}
                  onSelect={(color) =>
                    applyInlineColor('backgroundColor', color)
                  }
                  onReset={() =>
                    applyInlineColor('backgroundColor', 'transparent')
                  }
                />
                <FormatButton
                  label="清除文字格式"
                  onClick={() => applyEditorCommand('removeFormat')}
                >
                  <IconClear />
                </FormatButton>
              </div>
              <span className="wa-toolbar-spacer" />
              <Button
                size="small"
                theme="light"
                type="primary"
                icon={<IconImage />}
                onClick={openAssetModal}
              >
                插入图片
              </Button>
            </div>
          </div>

          <div className="wa-editor-canvas">
            <div
              ref={editorRef}
              className="wa-rich-editor"
              contentEditable
              suppressContentEditableWarning
              spellCheck
              data-placeholder="直接在这里输入正文，或让左侧 AI 生成文章…"
              onInput={handleEditorInput}
              onPaste={handleEditorPaste}
              onKeyDown={handleEditorKeyDown}
              onFocus={handleEditorFocus}
              onBlur={() => {
                saveEditorSelection();
                void persistCurrentDraftNow();
              }}
            />
          </div>

          <div className="wa-editor-foot-tip">
            支持标题、字体、字号、文字颜色、背景色、下划线、删除线、超链接、表格、代码、对齐、列表和图片；粘贴内容会自动转为纯文本，避免带入外部样式。
          </div>
        </section>

        <main className="wa-preview-panel">
          <div className="wa-preview-head wa-preview-head--compact">
            <span className="wa-eyebrow">实时预览</span>
            <h2>{activeTheme.name}</h2>
          </div>

          {(hasMockAsset || copyError) && (
            <div className="wa-preview-alerts">
              {hasMockAsset && (
                <div className="wa-alert is-warning" role="alert">
                  {MOCK_ASSET_WARNING}
                </div>
              )}
              {copyError && (
                <div className="wa-alert is-danger" role="alert">
                  {copyError}
                </div>
              )}
            </div>
          )}

          <div className="wa-preview-scroll">
            <div className="wa-phone">
              <div className="wa-phone__article">
                {isPreviewEmpty ? (
                  <div className="wa-preview-empty">
                    <IconArticle size="extra-large" />
                    <strong>开始创作公众号文章</strong>
                    <span>
                      在中间编辑器输入，或让 AI 生成内容
                    </span>
                  </div>
                ) : (
                  <div
                    className="wa-article-preview"
                    dangerouslySetInnerHTML={{ __html: previewHtml }}
                  />
                )}
              </div>
            </div>
          </div>
        </main>
      </div>

      <input
        ref={assetInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="wa-hidden-input"
        onChange={handleAssetFileChange}
      />

      <Modal
        title="插入图片素材"
        visible={assetModalVisible}
        width={760}
        onCancel={() => setAssetModalVisible(false)}
        footer={
          <div className="wa-modal-footer">
            <Button
              theme="borderless"
              type="tertiary"
              onClick={() => setAssetModalVisible(false)}
            >
              取消
            </Button>
            <Button
              theme="solid"
              type="primary"
              icon={<IconImage />}
              disabled={!selectedAssetSelectable}
              onClick={insertSelectedAsset}
            >
              插入到正文
            </Button>
          </div>
        }
      >
        <div className="wa-asset-modal">
          {hasMockAsset && (
            <div className="wa-mock-warning" role="alert">
              {MOCK_ASSET_WARNING}
            </div>
          )}
          <div className="wa-asset-modal__head">
            <div>
              <strong>选择素材库图片</strong>
              <span>点击卡片选择，可继续上传新图片</span>
            </div>
            <Button
              theme="light"
              type="primary"
              icon={<IconUpload />}
              loading={uploading}
              onClick={() => assetInputRef.current?.click()}
            >
              {uploading ? '正在上传…' : '上传新图片'}
            </Button>
          </div>
          {assetLoadError && (
            <div className="wa-alert is-warning">{assetLoadError}</div>
          )}
          {assets.length === 0 ? (
            <div className="wa-asset-empty">
              素材库还是空的，先上传一张 JPG / PNG 图片
            </div>
          ) : (
            <div className="wa-asset-grid wa-asset-grid--modal">
              {assets.map((asset) => (
                <AssetPickerCard
                  key={asset.id}
                  asset={asset}
                  selected={selectedAssetId === asset.id}
                  onSelect={() => setSelectedAssetId(asset.id)}
                />
              ))}
            </div>
          )}
          <div className="wa-asset-options">
            <div className="wa-field">
              <label htmlFor="wa-asset-caption">图片说明（可选）</label>
              <Input
                id="wa-asset-caption"
                value={assetCaption}
                onChange={setAssetCaption}
                placeholder="输入图片说明或留空"
                maxLength={160}
                showClear
              />
            </div>
            <div className="wa-asset-align">
              <label>对齐方式</label>
              <div
                className="wa-align-group"
                role="group"
                aria-label="图片对齐"
              >
                {(
                  [
                    ['left', '左对齐'],
                    ['center', '居中'],
                    ['right', '右对齐'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    className={
                      assetAlign === value ? 'is-active' : ''
                    }
                    onClick={() => setAssetAlign(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        title={linkExisting ? '编辑超链接' : '插入超链接'}
        visible={linkModalVisible}
        width={540}
        onCancel={() => setLinkModalVisible(false)}
        footer={
          <div className="wa-modal-footer">
            {linkExisting && (
              <Button
                theme="borderless"
                type="danger"
                icon={<IconUnlink />}
                onClick={removeExistingLink}
              >
                移除链接
              </Button>
            )}
            <span className="wa-modal-footer__spacer" />
            <Button
              theme="borderless"
              type="tertiary"
              onClick={() => setLinkModalVisible(false)}
            >
              取消
            </Button>
            <Button
              theme="solid"
              type="primary"
              icon={<IconLink />}
              onClick={applyLinkFromModal}
            >
              {linkExisting ? '更新链接' : '插入链接'}
            </Button>
          </div>
        }
      >
        <div className="wa-link-modal">
          <div className="wa-link-modal__hint">
            <IconLink />
            <span>
              支持 `https://`、`http://`、`mailto:` 和 `tel:`，可直接输入域名自动补全协议。
            </span>
          </div>
          <div className="wa-field">
            <label htmlFor="wa-link-url">链接地址</label>
            <Input
              id="wa-link-url"
              value={linkUrl}
              onChange={setLinkUrl}
              onEnterPress={applyLinkFromModal}
              placeholder="https://example.com"
              maxLength={2048}
              showClear
            />
          </div>
          <div className="wa-field">
            <label htmlFor="wa-link-text">显示文字</label>
            <Input
              id="wa-link-text"
              value={linkText}
              onChange={setLinkText}
              onEnterPress={applyLinkFromModal}
              placeholder="留空则使用选中文字或链接地址"
              maxLength={200}
              showClear
            />
          </div>
        </div>
      </Modal>

      <Modal
        title="插入表格"
        visible={tableModalVisible}
        width={560}
        onCancel={() => setTableModalVisible(false)}
        footer={
          <div className="wa-modal-footer">
            <Button
              theme="borderless"
              type="tertiary"
              onClick={() => setTableModalVisible(false)}
            >
              取消
            </Button>
            <Button
              theme="solid"
              type="primary"
              icon={<IconGridSquare />}
              onClick={insertEditorTable}
            >
              插入 {tableRows} × {tableCols} 表格
            </Button>
          </div>
        }
      >
        <div className="wa-table-modal">
          <div className="wa-table-modal__head">
            <div>
              <strong>
                {tableRows} × {tableCols}
              </strong>
              <span>点击网格快速选择，也可以在下方自定义行列数</span>
            </div>
            <button
              type="button"
              className={`wa-table-header-toggle ${
                tableHeader ? 'is-active' : ''
              }`}
              aria-pressed={tableHeader}
              onClick={() => {
                const next = !tableHeader;
                setTableHeader(next);
                if (next && tableRows < 2) setTableRows(2);
              }}
            >
              <i />
              {tableHeader ? '首行作为表头' : '不设置表头'}
            </button>
          </div>

          <EditorTablePicker
            rows={tableRows}
            columns={tableCols}
            onSelect={(rows, columns) => {
              setTableRows(
                tableHeader ? Math.max(2, rows) : rows
              );
              setTableCols(columns);
            }}
          />

          <div className="wa-table-size-fields">
            <label htmlFor="wa-table-rows">
              <span>行数</span>
              <Input
                id="wa-table-rows"
                type="number"
                min={tableHeader ? 2 : 1}
                max={20}
                value={String(tableRows)}
                onChange={(value) => {
                  const parsed = Number(value);
                  if (!Number.isFinite(parsed)) return;
                  setTableRows(
                    Math.min(
                      20,
                      Math.max(
                        tableHeader ? 2 : 1,
                        Math.round(parsed)
                      )
                    )
                  );
                }}
              />
            </label>
            <span className="wa-table-size-fields__times">×</span>
            <label htmlFor="wa-table-cols">
              <span>列数</span>
              <Input
                id="wa-table-cols"
                type="number"
                min={1}
                max={10}
                value={String(tableCols)}
                onChange={(value) => {
                  const parsed = Number(value);
                  if (!Number.isFinite(parsed)) return;
                  setTableCols(
                    Math.min(10, Math.max(1, Math.round(parsed)))
                  );
                }}
              />
            </label>
          </div>
          <p className="wa-table-modal__tip">
            插入后可直接编辑单元格，按 Tab 切换到下一格；在最后一格按 Tab 会自动新增一行。
          </p>
        </div>
      </Modal>

      <Modal
        title="草稿与生成记录"
        visible={historyModalVisible}
        width={860}
        footer={null}
        onCancel={() => setHistoryModalVisible(false)}
      >
        <div className="wa-history-modal">
          <div className="wa-history-head">
            <div
              className="wa-history-tabs"
              role="tablist"
              aria-label="记录类型"
            >
              <button
                type="button"
                role="tab"
                aria-selected={historyTab === 'drafts'}
                className={
                  historyTab === 'drafts' ? 'is-active' : ''
                }
                onClick={() => setHistoryTab('drafts')}
              >
                <IconHistory />
                <span>草稿记录</span>
                <b>{draftList.length}</b>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={historyTab === 'generations'}
                className={
                  historyTab === 'generations' ? 'is-active' : ''
                }
                onClick={() => setHistoryTab('generations')}
              >
                <IconArticle />
                <span>生成记录</span>
                <b>{generationList.length}</b>
              </button>
            </div>
            <div className="wa-history-head__actions">
              {historyTab === 'drafts' && (
                <Button
                  size="small"
                  theme="light"
                  type="primary"
                  icon={<IconPlus />}
                  loading={historyBusyId === 'new'}
                  disabled={Boolean(historyBusyId && historyBusyId !== 'new')}
                  onClick={() => void startNewDraft()}
                >
                  新建空白草稿
                </Button>
              )}
              <Button
                size="small"
                theme="borderless"
                type="tertiary"
                icon={<IconRefresh />}
                loading={historyLoading}
                onClick={() => void refreshHistoryLists()}
              >
                刷新
              </Button>
            </div>
          </div>

          {historyError && (
            <div className="wa-alert is-danger" role="alert">
              {historyError}
            </div>
          )}

          {historyLoading ? (
            <div className="wa-history-empty">
              <IconHistory size="extra-large" />
              <strong>正在加载记录…</strong>
            </div>
          ) : historyTab === 'drafts' ? (
            draftList.length === 0 ? (
              <div className="wa-history-empty">
                <IconHistory size="extra-large" />
                <strong>还没有保存的草稿</strong>
                <span>
                  输入主题、标题或正文后，后台会自动保存当前草稿。
                </span>
              </div>
            ) : (
              <div className="wa-history-list">
                {draftList.map((draft) => {
                  const isCurrent = draft.draftId === draftId;
                  const busy = historyBusyId === draft.draftId;
                  return (
                    <article
                      key={draft.draftId}
                      className={`wa-history-card ${
                        isCurrent ? 'is-current' : ''
                      }`}
                    >
                      <div className="wa-history-card__main">
                        <div className="wa-history-card__title">
                          <strong>
                            {draft.title || '未命名草稿'}
                          </strong>
                          {isCurrent && (
                            <Tag color="blue" size="small">
                              当前草稿
                            </Tag>
                          )}
                        </div>
                        <p>{draft.topic || '未填写文章主题'}</p>
                        <div className="wa-history-card__meta">
                          <span>
                            {getWechatTheme(
                              draft.theme,
                              draft.themeConfig
                            ).name}
                          </span>
                          <span>
                            {draft.wordCount.toLocaleString()} 字
                          </span>
                          <span>
                            {formatRecordTime(draft.updatedAt)}
                          </span>
                        </div>
                      </div>
                      <div className="wa-history-card__actions">
                        <Button
                          size="small"
                          theme="light"
                          type="primary"
                          loading={busy}
                          disabled={
                            Boolean(historyBusyId) && !busy
                          }
                          onClick={() => void restoreDraft(draft)}
                        >
                          {isCurrent ? '重新载入' : '打开草稿'}
                        </Button>
                        {!isCurrent && (
                          <Button
                            size="small"
                            theme="borderless"
                            type="danger"
                            icon={<IconDelete />}
                            aria-label="删除草稿"
                            title="删除草稿"
                            disabled={
                              Boolean(historyBusyId) && !busy
                            }
                            onClick={() =>
                              deleteDraftRecord(draft)
                            }
                          />
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : generationList.length === 0 ? (
            <div className="wa-history-empty">
              <IconArticle size="extra-large" />
              <strong>还没有 AI 生成记录</strong>
              <span>
                每次 AI 生成成功后，标题和正文都会记录在这里。
              </span>
            </div>
          ) : (
            <div className="wa-history-list">
              {generationList.map((record) => {
                const busy = historyBusyId === record.generationId;
                return (
                  <article
                    key={record.generationId}
                    className="wa-history-card"
                  >
                    <div className="wa-history-card__main">
                      <div className="wa-history-card__title">
                        <strong>{record.title}</strong>
                        {record.mock && (
                          <Tag color="orange" size="small">
                            示例
                          </Tag>
                        )}
                        {record.cached && (
                          <Tag color="green" size="small">
                            复用
                          </Tag>
                        )}
                      </div>
                      <p>{record.topic || '未填写文章主题'}</p>
                      <div className="wa-history-card__meta">
                        <span>
                          {getWechatTheme(record.theme).name}
                        </span>
                        <span>
                          {record.wordCount.toLocaleString()} 字
                        </span>
                        <span>
                          {formatRecordTime(record.createdAt)}
                        </span>
                      </div>
                    </div>
                    <div className="wa-history-card__actions">
                      <Button
                        size="small"
                        theme="light"
                        type="primary"
                        loading={busy}
                        disabled={Boolean(historyBusyId) && !busy}
                        onClick={() =>
                          void applyGenerationRecord(record, 'replace')
                        }
                      >
                        载入为新草稿
                      </Button>
                      <Button
                        size="small"
                        theme="borderless"
                        type="tertiary"
                        disabled={Boolean(historyBusyId) && !busy}
                        onClick={() =>
                          void applyGenerationRecord(record, 'append')
                        }
                      >
                        追加
                      </Button>
                      <Button
                        size="small"
                        theme="borderless"
                        type="danger"
                        icon={<IconDelete />}
                        aria-label="删除生成记录"
                        title="删除生成记录"
                        disabled={Boolean(historyBusyId) && !busy}
                        onClick={() =>
                          deleteGenerationRecord(record)
                        }
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      <Modal
        title="手动复制到公众号"
        visible={manualCopyVisible}
        width={760}
        onCancel={() => setManualCopyVisible(false)}
        footer={
          <div className="wa-modal-footer">
            <Button
              theme="light"
              type="primary"
              icon={<IconCopy />}
              onClick={selectManualCopy}
            >
              全选内容
            </Button>
            <Button
              theme="solid"
              type="primary"
              onClick={() => setManualCopyVisible(false)}
            >
              关闭
            </Button>
          </div>
        }
      >
        <div className="wa-alert is-warning">
          浏览器未允许自动写入剪贴板。请点击“全选内容”，再按 Ctrl+C / ⌘C
          复制，然后到公众号后台正文区粘贴。
        </div>
        <div
          ref={manualCopyRef}
          className="wa-manual-copy"
          contentEditable
          suppressContentEditableWarning
          dangerouslySetInnerHTML={{ __html: manualCopyHtml }}
        />
      </Modal>
    </div>
  );
};

function FormatButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      className={`wa-format-btn ${active ? 'is-active' : ''}`}
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function EditorColorTool({
  label,
  icon,
  value,
  presets,
  resetLabel,
  fallbackColor,
  onBeforeOpen,
  onSelect,
  onReset,
}: {
  label: string;
  icon: React.ReactNode;
  value: string;
  presets: readonly { value: string; label: string }[];
  resetLabel: string;
  fallbackColor: string;
  onBeforeOpen: () => void;
  onSelect: (color: string) => void;
  onReset: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const inputValue = /^#[0-9a-f]{6}$/i.test(value)
    ? value
    : fallbackColor;
  const isEmpty =
    !value || value === 'transparent' || value === 'inherit';

  return (
    <Popover
      trigger="click"
      position="bottomLeft"
      visible={visible}
      onVisibleChange={(next) => {
        if (next) onBeforeOpen();
        setVisible(next);
      }}
      showArrow
      contentClassName="wa-color-popover"
      content={
        <div className="wa-color-panel">
          <div className="wa-color-panel__head">
            <strong>{label}</strong>
            <span>作用于当前选中的文字</span>
          </div>
          <div className="wa-color-grid">
            {presets.map((preset) => (
              <button
                key={preset.value}
                type="button"
                className="wa-color-swatch"
                style={{ backgroundColor: preset.value }}
                title={preset.label}
                aria-label={`${label}：${preset.label}`}
                onClick={() => {
                  onSelect(preset.value);
                  setVisible(false);
                }}
              />
            ))}
          </div>
          <div className="wa-color-panel__foot">
            <label className="wa-color-picker">
              <input
                type="color"
                value={inputValue}
                onChange={(event) => {
                  onSelect(event.target.value);
                  setVisible(false);
                }}
              />
              <span>自定义颜色</span>
            </label>
            <button
              type="button"
              className="wa-color-reset"
              onClick={() => {
                onReset();
                setVisible(false);
              }}
            >
              {resetLabel}
            </button>
          </div>
        </div>
      }
    >
      <button
        type="button"
        className={`wa-format-btn wa-color-trigger ${
          isEmpty ? 'is-empty' : ''
        }`}
        title={label}
        aria-label={label}
      >
        {icon}
        <i
          style={{
            backgroundColor: isEmpty ? 'transparent' : value,
          }}
        />
      </button>
    </Popover>
  );
}

function EditorTablePicker({
  rows,
  columns,
  onSelect,
}: {
  rows: number;
  columns: number;
  onSelect: (rows: number, columns: number) => void;
}) {
  const [hover, setHover] = useState({ rows: 0, columns: 0 });
  const previewRows = hover.rows || Math.min(rows, 6);
  const previewColumns = hover.columns || Math.min(columns, 6);

  return (
    <div className="wa-table-picker">
      <div
        className="wa-table-picker__grid"
        role="grid"
        aria-label="选择表格行列数"
        onMouseLeave={() => setHover({ rows: 0, columns: 0 })}
      >
        {Array.from({ length: 36 }, (_, index) => {
          const row = Math.floor(index / 6) + 1;
          const column = (index % 6) + 1;
          const active =
            row <= previewRows && column <= previewColumns;
          const selected = rows === row && columns === column;
          return (
            <button
              key={`${row}-${column}`}
              type="button"
              className={`${active ? 'is-active' : ''} ${
                selected ? 'is-selected' : ''
              }`}
              aria-label={`${row} 行 ${column} 列`}
              aria-pressed={selected}
              onMouseEnter={() =>
                setHover({ rows: row, columns: column })
              }
              onFocus={() =>
                setHover({ rows: row, columns: column })
              }
              onClick={() => onSelect(row, column)}
            />
          );
        })}
      </div>
      <div className="wa-table-picker__label">
        点击网格快速选择，支持 1–10 列、最多 20 行
      </div>
    </div>
  );
}

function AssetPickerCard({
  asset,
  selected,
  onSelect,
}: {
  asset: Asset;
  selected: boolean;
  onSelect: () => void;
}) {
  const canSelect =
    asset.status === 'uploaded' || asset.status === 'mock';
  const previewSrc =
    asset.localUrl ||
    (asset.status === 'uploaded' && asset.wxUrl
      ? asset.wxUrl
      : mockImagePlaceholder(asset.filename));
  const status = assetStatusMeta(asset.status);

  return (
    <button
      type="button"
      className={`wa-asset-card wa-asset-pick ${
        selected ? 'is-selected' : ''
      } is-${asset.status}`}
      data-asset-id={asset.id}
      disabled={!canSelect}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <div className="wa-asset-thumb">
        <img src={previewSrc} alt={asset.filename} />
        {asset.status === 'uploading' && (
          <span className="wa-asset-mask">上传中…</span>
        )}
        {asset.status === 'failed' && (
          <span className="wa-asset-mask is-failed">上传失败</span>
        )}
      </div>
      <div className="wa-asset-info">
        <strong title={asset.filename}>{asset.filename}</strong>
        <div>
          <Tag size="small" color={status.color}>
            {status.label}
          </Tag>
          {asset.width && asset.height && (
            <small>
              {asset.width}×{asset.height}
            </small>
          )}
        </div>
      </div>
      {canSelect && (
        <span className="wa-asset-pick__check">
          {selected ? '✓' : ''}
        </span>
      )}
    </button>
  );
}

function assetStatusMeta(status: Asset['status']): {
  label: string;
  color: 'green' | 'orange' | 'red' | 'blue';
} {
  switch (status) {
    case 'uploaded':
      return { label: '已上传', color: 'green' };
    case 'mock':
      return { label: '模拟', color: 'orange' };
    case 'failed':
      return { label: '失败', color: 'red' };
    default:
      return { label: '上传中', color: 'blue' };
  }
}

function sortAssets(list: Asset[]) {
  return [...list].sort((a, b) => {
    const aUploading = a.status === 'uploading' || a.status === 'failed';
    const bUploading = b.status === 'uploading' || b.status === 'failed';
    if (aUploading !== bUploading) return aUploading ? -1 : 1;
    if (a.createdAt && b.createdAt) {
      return b.createdAt.localeCompare(a.createdAt);
    }
    return 0;
  });
}

function editorHasContent(html: string) {
  if (!html) return false;
  const parsed = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    'text/html'
  );
  return Boolean(
    (parsed.body.textContent || '').replace(/\u00a0/g, ' ').trim() ||
      parsed.body.querySelector('img, table, pre, .wx-divider')
  );
}

function editorWordCount(html: string) {
  if (!html) return 0;
  const parsed = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    'text/html'
  );
  return (parsed.body.textContent || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, '')
    .length;
}

function placeCaretAtEnd(element: HTMLElement) {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
  element.focus();
}

function placeCaretInElement(element: HTMLElement) {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(element);
  const text = (element.textContent || '').replace(/\u200b/g, '');
  if (text.trim()) {
    range.collapse(false);
  } else {
    range.collapse(true);
  }
  selection.removeAllRanges();
  selection.addRange(range);
}

function draftPayloadSignature(
  payload: Api.WechatArticle.DraftPayload
) {
  return JSON.stringify([
    payload.title,
    payload.html,
    payload.theme,
    payload.themeConfig,
    payload.topic,
    payload.outline,
    payload.tone,
  ]);
}

function normalizeToneValue(value: string): Tone {
  return ARTICLE_TONES.some((item) => item.value === value)
    ? (value as Tone)
    : 'friendly';
}

function hydrateDraftHtml(
  html: string,
  assets: Record<string, Asset>
) {
  const normalized = normalizeRichEditorHtml(html || '');
  if (!normalized) return '';
  const parsed = new DOMParser().parseFromString(
    `<body>${normalized}</body>`,
    'text/html'
  );
  parsed.body
    .querySelectorAll<HTMLImageElement>('img[data-asset-id]')
    .forEach((image) => {
      const assetId = image.getAttribute('data-asset-id') || '';
      const asset = assets[assetId];
      if (!asset) return;
      const src =
        asset.localUrl ||
        (asset.status === 'uploaded' && asset.wxUrl
          ? asset.wxUrl
          : mockImagePlaceholder(asset.filename));
      image.setAttribute('src', src);
    });
  return parsed.body.innerHTML;
}

function formatRecordTime(value: string) {
  if (!value) return '时间未知';
  const [date = '', time = ''] = value.split(' ');
  if (!date) return value;
  const shortDate = date.length >= 10 ? date.slice(5, 10) : date;
  const shortTime = time.slice(0, 5);
  return shortTime ? `${shortDate} ${shortTime}` : shortDate;
}

function draftSaveStatusText(
  state: DraftSaveState,
  savedAt: string
) {
  switch (state) {
    case 'loading':
      return '正在恢复草稿…';
    case 'dirty':
      return '待自动保存…';
    case 'saving':
      return '正在保存草稿…';
    case 'saved': {
      const time = savedAt.split(' ')[1]?.slice(0, 5);
      return time ? `已保存 ${time}` : '草稿已保存';
    }
    case 'error':
      return '草稿保存失败';
    default:
      return '草稿自动保存';
  }
}

async function prepareUploadFile(file: File): Promise<File> {
  const isDirect =
    (file.type === 'image/jpeg' || file.type === 'image/png') &&
    file.size <= IMAGE_COMPRESS_BYTES;
  if (isDirect) return file;
  if (file.size > 30 * 1024 * 1024) {
    throw new Error('图片不能超过 30MB，请先压缩后再上传');
  }
  const compressed = await compressImageFile(file, {
    mime: 'image/jpeg',
    maxBytes: IMAGE_COMPRESS_BYTES,
    maxDimension: 2400,
    backgroundFill: '#ffffff',
  });
  return new File(
    [compressed.blob],
    replaceExtension(file.name, 'jpg'),
    {
      type: 'image/jpeg',
      lastModified: Date.now(),
    }
  );
}

function replaceExtension(filename: string, extension: string) {
  const base = filename.replace(/\.[^.]+$/, '');
  return `${base || 'image'}.${extension}`;
}

function apiErrorText(error: unknown, fallback: string) {
  if (!error) return fallback;
  if (error instanceof Error && error.message && !('response' in error)) {
    return error.message;
  }
  const value = error as {
    message?: string;
    response?: { data?: { msg?: string; message?: string } };
  };
  return (
    value.response?.data?.msg ||
    value.response?.data?.message ||
    value.message ||
    fallback
  );
}

export default WechatArticlePage;
