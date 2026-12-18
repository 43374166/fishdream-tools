import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Typography,
  Upload,
} from '@douyinfe/semi-ui';
import {
  IconDelete,
  IconDownload,
  IconEdit,
  IconFile,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconUpload,
} from '@douyinfe/semi-icons';
import type { BeforeUploadProps } from '@douyinfe/semi-ui/lib/es/upload';
import {
  createContract,
  deleteContract,
  fetchContract,
  fetchContracts,
  fetchContractStats,
  generateContractDraft,
  importContractFile,
  normalizeContractFormatting,
  updateContract,
} from '@/api/Contract';
import { useFileUpload } from '@/features/ai/useFileUpload';
import { ocrCacheKey, recognizeFiles } from '@/features/ai/ocrEngine';
import { AiEntitlementHint } from '@/components/MembershipEntitlement';
import './contract-management.scss';

const { Text } = Typography;

const CONTRACT_TYPES: Array<{ value: string; label: string }> = [
  '通用合同',
  '采购合同',
  '销售合同',
  '服务合同',
  '劳动合同',
  '租赁合同',
  '保密协议',
  '合作协议',
].map((value) => ({ value, label: value }));

const STATUS_OPTIONS: Array<{ value: Api.Contract.Status; label: string }> = [
  { value: 'draft', label: '草稿' },
  { value: 'pending', label: '待签署' },
  { value: 'signed', label: '已签署' },
  { value: 'archived', label: '已归档' },
];

const STATUS_META: Record<
  Api.Contract.Status,
  { label: string; color: 'grey' | 'orange' | 'green' | 'blue' }
> = {
  draft: { label: '草稿', color: 'grey' },
  pending: { label: '待签署', color: 'orange' },
  signed: { label: '已签署', color: 'green' },
  archived: { label: '已归档', color: 'blue' },
};

const SOURCE_META: Record<Api.Contract.SourceType, string> = {
  manual: '手动创建',
  ai: 'AI 起草',
  import: '文件导入',
};

const EMPTY_DRAFT: DraftState = {
  title: '',
  contractType: '通用合同',
  status: 'draft',
  content: '',
  sourceType: 'manual',
};

interface DraftState {
  title: string;
  contractType: string;
  status: Api.Contract.Status;
  content: string;
  sourceType: Api.Contract.SourceType;
}

interface AIDraftForm {
  title: string;
  contractType: string;
  partyA: string;
  partyB: string;
  amount: string;
  term: string;
  paymentTerms: string;
  requirements: string;
}

const EMPTY_AI_FORM: AIDraftForm = {
  title: '',
  contractType: '采购合同',
  partyA: '',
  partyB: '',
  amount: '',
  term: '',
  paymentTerms: '',
  requirements: '',
};

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp']);
const SUPPORTED_IMPORT_EXTENSIONS = new Set([
  'pdf',
  'docx',
  'doc',
  'txt',
  'md',
  ...IMAGE_EXTENSIONS,
]);

const ContractManagement: React.FC = () => {
  const [rows, setRows] = useState<Api.Contract.ContractListItem[]>([]);
  const [stats, setStats] = useState<Api.Contract.Stats>({
    total: 0,
    draft: 0,
    pending: 0,
    signed: 0,
    archived: 0,
  });
  const [selected, setSelected] = useState<Api.Contract.Contract | null>(null);
  const [draft, setDraft] = useState<DraftState>(EMPTY_DRAFT);
  const [savedDraftKey, setSavedDraftKey] = useState(draftKey(EMPTY_DRAFT));
  const [statusFilter, setStatusFilter] = useState<'all' | Api.Contract.Status>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [listLoading, setListLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [normalizing, setNormalizing] = useState(false);
  const [exporting, setExporting] = useState<'word' | 'pdf' | null>(null);
  const [aiVisible, setAiVisible] = useState(false);
  const [aiForm, setAiForm] = useState<AIDraftForm>(EMPTY_AI_FORM);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotes, setAiNotes] = useState<string[]>([]);
  const [importVisible, setImportVisible] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importType, setImportType] = useState('通用合同');
  const [importing, setImporting] = useState(false);
  const [importStage, setImportStage] = useState('');
  const [ocrProgress, setOcrProgress] = useState(0);
  const initialOpenDone = useRef(false);
  const editingRef = useRef<HTMLTextAreaElement | null>(null);
  const { upload, progress: uploadProgress } = useFileUpload();

  const currentKey = draftKey(draft);
  const dirty = currentKey !== savedDraftKey;

  const loadList = useCallback(async () => {
    setListLoading(true);
    try {
      const response = await fetchContracts({
        pageNum: 1,
        pageSize: 100,
        status: statusFilter === 'all' ? undefined : statusFilter,
        keyword: debouncedSearch.trim() || undefined,
      });
      if (!response.data) throw new Error(errorText(response.error, '加载合同列表失败'));
      setRows(response.data.rows ?? []);
      return response.data.rows ?? [];
    } finally {
      setListLoading(false);
    }
  }, [debouncedSearch, statusFilter]);

  const refreshStats = useCallback(async () => {
    const response = await fetchContractStats();
    if (response.data) setStats(response.data);
  }, []);

  const applyContract = useCallback((item: Api.Contract.Contract) => {
    const next: DraftState = {
      title: item.title,
      contractType: item.contractType,
      status: item.status,
      content: item.content,
      sourceType: item.sourceType,
    };
    setSelected(item);
    setDraft(next);
    setSavedDraftKey(draftKey(next));
    setAiNotes([]);
  }, []);

  const openContract = useCallback(
    async (id: number, force = false) => {
      if (!force && selected?.id === id) return;
      const run = async () => {
        setDetailLoading(true);
        try {
          const response = await fetchContract(id);
          if (!response.data) throw new Error(errorText(response.error, '加载合同失败'));
          applyContract(response.data);
        } catch (error) {
          Toast.error(errorMessage(error));
        } finally {
          setDetailLoading(false);
        }
      };
      if (dirty && !force) {
        Modal.confirm({
          title: '当前合同有未保存的修改',
          content: '切换后将丢失这些修改，是否继续？',
          okText: '继续切换',
          cancelText: '留在当前合同',
          onOk: run,
        });
        return;
      }
      await run();
    },
    [applyContract, dirty, selected?.id]
  );

  const startNew = useCallback(() => {
    const run = () => {
      setSelected(null);
      setDraft({ ...EMPTY_DRAFT });
      setSavedDraftKey(draftKey(EMPTY_DRAFT));
      setAiNotes([]);
      window.setTimeout(() => editingRef.current?.focus(), 80);
    };
    if (dirty) {
      Modal.confirm({
        title: '新建合同会离开当前草稿',
        content: '当前修改尚未保存，是否继续新建？',
        okText: '继续新建',
        cancelText: '取消',
        onOk: run,
      });
      return;
    }
    run();
  }, [dirty]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(async () => {
      try {
        const nextRows = await loadList();
        if (alive && !initialOpenDone.current) {
          initialOpenDone.current = true;
          if (nextRows.length > 0) {
            const response = await fetchContract(nextRows[0].id);
            if (alive && response.data) applyContract(response.data);
          }
        }
      } catch (error) {
        if (alive) Toast.error(errorMessage(error));
      }
    }, debouncedSearch ? 0 : 20);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [applyContract, debouncedSearch, loadList]);

  useEffect(() => {
    refreshStats().catch(() => undefined);
  }, [refreshStats]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const updateDraft = <K extends keyof DraftState>(key: K, value: DraftState[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    if (!draft.title.trim()) {
      Toast.warning('请填写合同名称');
      editingRef.current?.focus();
      return;
    }
    if (!draft.content.trim()) {
      Toast.warning('请填写合同正文，或使用 AI 起草/文件导入');
      return;
    }
    setSaving(true);
    try {
      const payload: Api.Contract.SaveRequest = {
        title: draft.title.trim(),
        contractType: draft.contractType,
        status: draft.status,
        content: draft.content,
        revision: selected?.revision,
        sourceType: draft.sourceType,
      };
      const response = selected
        ? await updateContract(selected.id, payload)
        : await createContract(payload);
      if (!response.data) throw new Error(errorText(response.error, '保存合同失败'));
      setStatusFilter('all');
      applyContract(response.data);
      await Promise.all([loadList(), refreshStats()]);
      Toast.success(response.data.title + ' 已保存');
    } catch (error) {
      Toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const removeSelected = async () => {
    if (!selected) return;
    try {
      const response = await deleteContract(selected.id);
      if (!response.data) throw new Error(errorText(response.error, '删除合同失败'));
      setSelected(null);
      setDraft({ ...EMPTY_DRAFT });
      setSavedDraftKey(draftKey(EMPTY_DRAFT));
      await Promise.all([loadList(), refreshStats()]);
      Toast.success('合同已删除');
    } catch (error) {
      Toast.error(errorMessage(error));
    }
  };

  const normalizeSelectedFormatting = async () => {
    if (!selected) return;
    setNormalizing(true);
    try {
      const response = await normalizeContractFormatting(selected.id);
      if (!response.data) throw new Error(errorText(response.error, '整理合同换行失败'));
      const changed = response.data.revision !== selected.revision;
      applyContract(response.data);
      await loadList();
      Toast.success(
        changed
          ? '已合并软换行并清理页码，合同已保存为新版本'
          : '当前合同无需继续整理'
      );
    } catch (error) {
      Toast.error(errorMessage(error));
    } finally {
      setNormalizing(false);
    }
  };

  const applyAIContent = (result: Api.Contract.AIDraftResponse, cached = false) => {
    const next: DraftState = {
      ...draft,
      title: result.title || draft.title,
      contractType: aiForm.contractType || draft.contractType,
      status: selected?.status ?? 'draft',
      content: result.content,
      sourceType: 'ai',
    };
    setDraft(next);
    setAiNotes(result.highlights ?? []);
    setAiVisible(false);
    Toast.success(
      cached
        ? '已复用之前生成的合同草稿，未重复调用 AI'
        : 'AI 合同草稿已填入编辑器，请核对后保存'
    );
  };

  const generateAIContract = async () => {
    setAiLoading(true);
    try {
      const response = await generateContractDraft({
        ...aiForm,
        language: '简体中文',
      });
      if (!response.data) throw new Error(errorText(response.error, 'AI 起草失败'));
      applyAIContent(response.data, Boolean(response.data.cached));
    } catch (error) {
      Toast.error(errorMessage(error));
    } finally {
      setAiLoading(false);
    }
  };

  const runAIGeneration = () => {
    if (
      !aiForm.partyA.trim() &&
      !aiForm.partyB.trim() &&
      !aiForm.amount.trim() &&
      !aiForm.requirements.trim()
    ) {
      Toast.warning('请至少填写合同主体、金额或起草要求中的一项');
      return;
    }
    if (dirty && draft.content.trim()) {
      Modal.confirm({
        title: '使用 AI 草稿替换当前正文？',
        content: '当前编辑器有未保存内容。生成后会用 AI 草稿替换正文，原内容不会自动保留。',
        okText: '继续生成',
        cancelText: '保留当前内容',
        onOk: generateAIContract,
      });
      return;
    }
    void generateAIContract();
  };

  const selectImportFile = (before: BeforeUploadProps) => {
    const file = before.file.fileInstance;
    if (!file) return false;
    const ext = extensionOf(file.name);
    if (!SUPPORTED_IMPORT_EXTENSIONS.has(ext)) {
      Toast.warning('支持 Word、PDF、TXT、Markdown 和常见图片格式');
      return false;
    }
    if (file.size > 100 * 1024 * 1024) {
      Toast.warning('文件不能超过 100MB');
      return false;
    }
    setImportFile(file);
    setOcrProgress(0);
    setImportStage('');
    return false;
  };

  const openImportPanel = () => {
    if (!dirty) {
      setImportVisible(true);
      return;
    }
    Modal.confirm({
      title: '当前合同有未保存的修改',
      content: '导入完成后会打开新的可编辑合同。建议先保存当前内容，再继续导入。',
      okText: '继续导入',
      cancelText: '返回保存',
      onOk: () => setImportVisible(true),
    });
  };

  const runImport = async () => {
    if (!importFile) {
      Toast.warning('请先选择合同文件');
      return;
    }
    const ext = extensionOf(importFile.name);
    if (ext === 'doc') {
      Toast.warning('暂不支持旧版 DOC，请在 Word 中另存为 DOCX 后上传');
      return;
    }
    setImporting(true);
    setImportStage('正在安全上传原文件');
    try {
      const info = await upload(importFile);
      setImportStage('正在检查历史记录并解析合同');
      let response = await importContractFile({
        fileId: Number(info.id),
        contractType: importType,
      });
      if (
        !response.data &&
        isOCRImportError(response.error) &&
        (IMAGE_EXTENSIONS.has(ext) || ext === 'pdf')
      ) {
        setImportStage('文件没有可直接提取的文字，正在本地识别');
        const ocr = await recognizeFiles(
          [importFile],
          (progress, message) => {
            setOcrProgress(progress);
            setImportStage(message);
          },
          ocrCacheKey(info.fileHash)
        );
        const extractedText = ocr.text.trim();
        if (extractedText.length < 20) {
          throw new Error('未能识别出足够的合同文字，请上传更清晰的文件');
        }
        setImportStage('文字识别完成，正在创建可编辑合同');
        response = await importContractFile({
          fileId: Number(info.id),
          contractType: importType,
          extractedText,
        });
      }
      if (!response.data) throw new Error(errorText(response.error, '合同导入失败'));
      setStatusFilter('all');
      applyContract(response.data);
      setImportVisible(false);
      setImportFile(null);
      await Promise.all([loadList(), refreshStats()]);
      Toast.success(
        response.data.reused
          ? '已复用之前转换的合同，无需重新解析'
          : '合同文件已转换为可编辑合同'
      );
    } catch (error) {
      Toast.error(errorMessage(error));
    } finally {
      setImporting(false);
      setImportStage('');
      setOcrProgress(0);
    }
  };

  const exportWord = async () => {
    if (!ensureExportable(draft)) return;
    setExporting('word');
    try {
      const module = await import('@turbodocx/html-to-docx');
      const HtmlToDocx = module.default;
      const title = escapeHtml(draft.title || '未命名合同');
      const body = contractBodyLines(draft.content, draft.title)
        .map((line) => {
          const safe = escapeHtml(line);
          if (!line.trim()) return '<p style="margin:0;height:10pt;"></p>';
          if (isContractHeading(line)) {
            return `<h2 style="font-size:15pt;font-weight:bold;margin:18pt 0 8pt;">${safe}</h2>`;
          }
          return `<p style="font-size:11pt;line-height:1.8;margin:0 0 8pt;text-align:justify;">${safe}</p>`;
        })
        .join('');
      const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8"><title>${title}</title></head>
        <body style="font-family:SimSun,serif;color:#111;">
          <h1 style="text-align:center;font-size:20pt;margin:0 0 28pt;">${title}</h1>
          ${body}
        </body></html>`;
      const output = await HtmlToDocx(html, null, {
        orientation: 'portrait',
        margins: { top: 1134, right: 1247, bottom: 1134, left: 1247 },
        title: draft.title,
        creator: '鱼梦工具',
        description: '由合同管理工作台导出',
        font: 'SimSun',
        fontSize: 22,
        lang: 'zh-CN',
        decodeUnicode: true,
      });
      const blob =
        output instanceof Blob
          ? output
          : new Blob([output], {
              type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            });
      downloadBlob(blob, `${safeFileName(draft.title)}.docx`);
      Toast.success('Word 合同已导出');
    } catch (error) {
      Toast.error('Word 导出失败：' + errorMessage(error));
    } finally {
      setExporting(null);
    }
  };

  const exportPDF = async () => {
    if (!ensureExportable(draft)) return;
    setExporting('pdf');
    let exportNode: HTMLDivElement | null = null;
    try {
      exportNode = buildPDFExportNode(draft);
      document.body.appendChild(exportNode);
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const { toCanvas } = await import('html-to-image');
      const canvas = await toCanvas(exportNode, {
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        cacheBust: true,
      });
      const { jsPDF } = await import('jspdf');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });
      const pageHeight = Math.max(1, Math.floor((canvas.width * 297) / 210));
      let offset = 0;
      let pageIndex = 0;
      while (offset < canvas.height) {
        const sliceHeight = Math.min(pageHeight, canvas.height - offset);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = pageHeight;
        const context = pageCanvas.getContext('2d');
        if (!context) throw new Error('当前浏览器无法创建 PDF 页面');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        context.drawImage(
          canvas,
          0,
          offset,
          canvas.width,
          sliceHeight,
          0,
          0,
          canvas.width,
          sliceHeight
        );
        if (pageIndex > 0) pdf.addPage('a4', 'portrait');
        pdf.addImage(
          pageCanvas.toDataURL('image/jpeg', 0.94),
          'JPEG',
          0,
          0,
          210,
          297,
          undefined,
          'FAST'
        );
        offset += sliceHeight;
        pageIndex += 1;
      }
      pdf.setProperties({
        title: draft.title,
        subject: '合同文档',
        author: '鱼梦工具',
      });
      pdf.save(`${safeFileName(draft.title)}.pdf`);
      Toast.success(`PDF 已导出，共 ${pageIndex} 页`);
    } catch (error) {
      Toast.error('PDF 导出失败：' + errorMessage(error));
    } finally {
      exportNode?.remove();
      setExporting(null);
    }
  };

  const previewBlocks = useMemo(
    () => previewLines(draft.content, draft.title),
    [draft.content, draft.title]
  );
  const filterCounts = useMemo(
    () => ({
      all: stats.total,
      draft: stats.draft,
      pending: stats.pending,
      signed: stats.signed,
      archived: stats.archived,
    }),
    [stats]
  );

  return (
    <div className="ctm-page">
      <header className="ctm-header">
        <div className="ctm-header__intro">
          <div className="ctm-brand-mark">合</div>
          <div>
            <div className="ctm-header__title-row">
              <h1>合同管理</h1>
              <span>CONTRACT STUDIO</span>
            </div>
            <p>从起草、导入到签署归档，把合同正文和原始文件放在同一个工作台。</p>
          </div>
        </div>
        <div className="ctm-header__actions">
          <Button icon={<IconUpload />} onClick={openImportPanel}>
            文件转合同
          </Button>
          <Button
            icon={<IconEdit />}
            theme="light"
            type="primary"
            onClick={() => setAiVisible(true)}
          >
            AI 帮我写
          </Button>
          <Button icon={<IconPlus />} type="primary" onClick={startNew}>
            新建合同
          </Button>
        </div>
      </header>

      <div className="ctm-workspace">
        <aside className="ctm-library">
          <div className="ctm-library__head">
            <div>
              <strong>合同库</strong>
              <Text type="tertiary" size="small">
                {rows.length} 份
              </Text>
            </div>
            <Button
              size="small"
              theme="borderless"
              icon={<IconRefresh />}
              onClick={() => {
                loadList().catch((error) => Toast.error(errorMessage(error)));
                refreshStats().catch(() => undefined);
              }}
            />
          </div>
          <Input
            prefix={<IconSearch />}
            value={search}
            onChange={setSearch}
            placeholder="搜索名称、类型或条款"
            showClear
          />
          <div className="ctm-filter-row">
            {(['all', 'draft', 'pending', 'signed', 'archived'] as const).map((value) => (
              <button
                type="button"
                key={value}
                className={statusFilter === value ? 'is-active' : ''}
                onClick={() => setStatusFilter(value)}
              >
                {value === 'all' ? '全部' : STATUS_META[value].label}
                <span>{filterCounts[value]}</span>
              </button>
            ))}
          </div>
          <div className="ctm-contract-list">
            {listLoading ? (
              <div className="ctm-loading">
                <Spin />
              </div>
            ) : rows.length === 0 ? (
              <Empty
                title="暂无合同"
                description="新建合同，或从 Word、PDF、图片导入。"
                style={{ padding: '42px 12px' }}
              />
            ) : (
              rows.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`ctm-contract-item ${
                    selected?.id === item.id ? 'is-active' : ''
                  }`}
                  onClick={() => openContract(item.id)}
                >
                  <span className="ctm-contract-item__top">
                    <span className="ctm-contract-item__title">{item.title}</span>
                    <Tag size="small" color={STATUS_META[item.status]?.color ?? 'grey'}>
                      {STATUS_META[item.status]?.label ?? item.status}
                    </Tag>
                  </span>
                  <span className="ctm-contract-item__preview">
                    {item.preview || '还没有正文内容'}
                  </span>
                  <span className="ctm-contract-item__meta">
                    <span>{item.contractType}</span>
                    <span>{SOURCE_META[item.sourceType] ?? '合同'}</span>
                    <span>{formatDate(item.updatedAt)}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        </aside>

        <main className="ctm-editor-shell">
          <div className="ctm-editor-top">
            <div className="ctm-title-editor">
              <Input
                value={draft.title}
                onChange={(value) => updateDraft('title', value)}
                placeholder="输入合同名称"
                size="large"
                className="ctm-title-input"
              />
              <div className="ctm-title-meta">
                {selected ? (
                  <>
                    <Tag color={STATUS_META[selected.status]?.color ?? 'grey'}>
                      {STATUS_META[selected.status]?.label}
                    </Tag>
                    <span>{SOURCE_META[draft.sourceType]}</span>
                    <span>第 {selected.revision} 版</span>
                  </>
                ) : (
                  <span>新合同 · 保存后进入合同库</span>
                )}
                {dirty ? <span className="ctm-dirty-dot">有未保存修改</span> : null}
              </div>
            </div>
            <div className="ctm-editor-actions">
              <Select<string>
                value={draft.contractType}
                optionList={CONTRACT_TYPES}
                onChange={(value) => updateDraft('contractType', String(value))}
                style={{ width: 132 }}
              />
              <Select<string>
                value={draft.status}
                optionList={STATUS_OPTIONS}
                onChange={(value) =>
                  updateDraft('status', String(value) as Api.Contract.Status)
                }
                style={{ width: 105 }}
              />
              <Button
                loading={exporting === 'word'}
                disabled={Boolean(exporting)}
                icon={<IconDownload />}
                onClick={exportWord}
              >
                Word
              </Button>
              <Button
                loading={exporting === 'pdf'}
                disabled={Boolean(exporting)}
                icon={<IconDownload />}
                onClick={exportPDF}
              >
                PDF
              </Button>
              {selected?.sourceType === 'import' ? (
                <Button
                  loading={normalizing}
                  disabled={Boolean(exporting)}
                  icon={<IconRefresh />}
                  onClick={normalizeSelectedFormatting}
                >
                  整理换行
                </Button>
              ) : null}
              <Button type="primary" loading={saving} disabled={!dirty} onClick={save}>
                保存合同
              </Button>
              {selected ? (
                <Popconfirm
                  title="删除这份合同？"
                  content="删除后不可恢复，已上传的原始文件仍会保留在文件库。"
                  okType="danger"
                  onConfirm={removeSelected}
                >
                  <Button type="danger" theme="borderless" icon={<IconDelete />} />
                </Popconfirm>
              ) : null}
            </div>
          </div>

          {selected?.fileName ? (
            <div className="ctm-source-file">
              <IconFile />
              <span>原始文件</span>
              <a href={selected.fileUrl} target="_blank" rel="noreferrer">
                {selected.fileName}
              </a>
              <Text type="tertiary" size="small">
                正文已转换为可编辑版本
              </Text>
            </div>
          ) : null}

          {aiNotes.length > 0 ? (
            <div className="ctm-ai-notes">
              <strong>AI 起草提示</strong>
              {aiNotes.map((note) => (
                <Tag key={note} color="blue">
                  {note}
                </Tag>
              ))}
            </div>
          ) : null}

          <div className="ctm-writing-grid">
            <section className="ctm-editor-pane">
              <div className="ctm-pane-head">
                <div>
                  <span className="ctm-pane-kicker">EDITABLE DRAFT</span>
                  <strong>合同正文</strong>
                </div>
                <span>{countChars(draft.content).toLocaleString()} 字</span>
              </div>
              {detailLoading ? (
                <div className="ctm-loading ctm-loading--editor">
                  <Spin tip="正在打开合同" />
                </div>
              ) : (
                <TextArea
                  ref={editingRef as React.Ref<HTMLTextAreaElement>}
                  className="ctm-text-editor"
                  value={draft.content}
                  onChange={(value) => updateDraft('content', value)}
                  placeholder={`在这里书写合同正文……\n\n例如：\n合同标题\n\n甲方：____\n乙方：____\n\n第一条 合作内容\n……`}
                  autosize={false}
                />
              )}
            </section>

            <section className="ctm-preview-pane">
              <div className="ctm-pane-head ctm-pane-head--preview">
                <div>
                  <span className="ctm-pane-kicker">LIVE PREVIEW</span>
                  <strong>排版预览</strong>
                </div>
                <span>A4 · 自动分页导出</span>
              </div>
              <div className="ctm-preview-scroll">
                <article className="ctm-paper">
                  <h2>{draft.title || '未命名合同'}</h2>
                  {previewBlocks.length > 0 ? (
                    previewBlocks.map((block, index) =>
                      block.kind === 'heading' ? (
                        <h3 key={`${block.text}-${index}`}>{block.text}</h3>
                      ) : (
                        <p key={`${block.text}-${index}`}>{block.text || '\u00a0'}</p>
                      )
                    )
                  ) : (
                    <div className="ctm-paper-empty">
                      <IconFile size="extra-large" />
                      <p>合同正文会实时显示在这里</p>
                      <span>可以手写、让 AI 起草，或上传文件自动转换。</span>
                    </div>
                  )}
                  <footer>
                    <span>{draft.contractType}</span>
                    <span>鱼梦工具 · Contract Studio</span>
                  </footer>
                </article>
              </div>
            </section>
          </div>
        </main>
      </div>

      <SideSheet
        title="AI 帮我写合同"
        visible={aiVisible}
        onCancel={() => !aiLoading && setAiVisible(false)}
        width={560}
        footer={
          <div className="ctm-sheet-footer">
            <Button disabled={aiLoading} onClick={() => setAiVisible(false)}>
              取消
            </Button>
            <Button type="primary" loading={aiLoading} onClick={runAIGeneration}>
              {aiLoading ? '正在起草…' : '生成并填入编辑器'}
            </Button>
          </div>
        }
      >
        <div className="ctm-sheet-intro">
          <div className="ctm-sheet-icon">AI</div>
          <div>
            <strong>提供关键信息，生成可继续编辑的完整合同</strong>
            <p>AI 不会补造未提供的统一社会信用代码、账号或精确日期。</p>
          </div>
        </div>
        <AiEntitlementHint
          className="ctm-ai-entitlement"
          feature="合同 AI 起草"
          featureKey="contractDraftRequired"
          note="不会消耗合同审计的每月次数。"
        />
        <div className="ctm-form-grid">
          <Field label="合同类型">
            <Select<string>
              value={aiForm.contractType}
              optionList={CONTRACT_TYPES}
              onChange={(value) =>
                setAiForm((current) => ({ ...current, contractType: String(value) }))
              }
              style={{ width: '100%' }}
            />
          </Field>
          <Field label="合同名称（可选）">
            <Input
              value={aiForm.title}
              onChange={(value) => setAiForm((current) => ({ ...current, title: value }))}
              placeholder="例如：年度设备采购合同"
            />
          </Field>
          <Field label="甲方">
            <Input
              value={aiForm.partyA}
              onChange={(value) => setAiForm((current) => ({ ...current, partyA: value }))}
              placeholder="公司或个人全称"
            />
          </Field>
          <Field label="乙方">
            <Input
              value={aiForm.partyB}
              onChange={(value) => setAiForm((current) => ({ ...current, partyB: value }))}
              placeholder="公司或个人全称"
            />
          </Field>
          <Field label="合同金额">
            <Input
              value={aiForm.amount}
              onChange={(value) => setAiForm((current) => ({ ...current, amount: value }))}
              placeholder="例如：人民币 80 万元（含税）"
            />
          </Field>
          <Field label="合同期限">
            <Input
              value={aiForm.term}
              onChange={(value) => setAiForm((current) => ({ ...current, term: value }))}
              placeholder="例如：2027 年 1 月至 12 月"
            />
          </Field>
        </div>
        <Field label="付款安排">
          <Input
            value={aiForm.paymentTerms}
            onChange={(value) =>
              setAiForm((current) => ({ ...current, paymentTerms: value }))
            }
            placeholder="例如：合同签订后 30%，验收通过后 70%"
          />
        </Field>
        <Field label="交易内容与特别要求">
          <TextArea
            value={aiForm.requirements}
            onChange={(value) =>
              setAiForm((current) => ({ ...current, requirements: value }))
            }
            placeholder="说明采购标的、服务范围、验收标准、保密要求、违约责任等你希望重点约定的内容。"
            autosize={{ minRows: 6, maxRows: 12 }}
          />
        </Field>
        {aiLoading ? (
          <div className="ctm-ai-loading">
            <Spin />
            <span>正在组织条款、校验结构和生成完整正文，通常需要数十秒。</span>
          </div>
        ) : null}
        <Text type="tertiary" size="small">
          AI 结果仅用于辅助起草。签署前请核对全部商业信息，并由专业人员完成法律审查。
        </Text>
      </SideSheet>

      <SideSheet
        title="上传文件，转换为可编辑合同"
        visible={importVisible}
        onCancel={() => !importing && setImportVisible(false)}
        width={560}
        footer={
          <div className="ctm-sheet-footer">
            <Button disabled={importing} onClick={() => setImportVisible(false)}>
              取消
            </Button>
            <Button
              type="primary"
              loading={importing}
              disabled={!importFile}
              onClick={runImport}
            >
              转换并加入合同库
            </Button>
          </div>
        }
      >
        <div className="ctm-import-types">
          <div>
            <strong>Word / PDF</strong>
            <span>提取正文并保留条款结构</span>
          </div>
          <div>
            <strong>图片 / 扫描件</strong>
            <span>浏览器本地 OCR，再转为合同</span>
          </div>
          <div>
            <strong>原始文件</strong>
            <span>安全保存，可随时回看</span>
          </div>
        </div>
        <Upload
          action="#"
          accept=".pdf,.docx,.doc,.txt,.md,.png,.jpg,.jpeg,.webp,.bmp"
          showUploadList={false}
          beforeUpload={selectImportFile}
          disabled={importing}
        >
          <div className={`ctm-upload-zone ${importFile ? 'has-file' : ''}`}>
            {importFile ? (
              <>
                <IconFile size="extra-large" />
                <strong>{importFile.name}</strong>
                <span>{formatSize(importFile.size)} · 点击重新选择</span>
              </>
            ) : (
              <>
                <IconUpload size="extra-large" />
                <strong>选择或拖入合同文件</strong>
                <span>DOCX、PDF、TXT、Markdown、JPG、PNG、WebP · 最大 100MB</span>
              </>
            )}
          </div>
        </Upload>
        <Field label="合同类型">
          <Select<string>
            value={importType}
            optionList={CONTRACT_TYPES}
            onChange={(value) => setImportType(String(value))}
            style={{ width: '100%' }}
          />
        </Field>
        {importing ? (
          <div className="ctm-import-progress">
            <Progress
              percent={
                ocrProgress > 0
                  ? ocrProgress
                  : importStage.includes('上传')
                    ? uploadProgress
                    : 45
              }
              strokeWidth={6}
              showInfo={false}
            />
            <span>{importStage || '正在处理文件…'}</span>
          </div>
        ) : null}
        <div className="ctm-import-note">
          <strong>隐私说明</strong>
          <span>
            图片文字识别在你的浏览器本地完成。服务端只接收整理后的文本和原文件引用，
            AI 起草与审查使用平台已配置的模型服务。
          </span>
        </div>
      </SideSheet>
    </div>
  );
};

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <label className="ctm-field">
    <span>{label}</span>
    {children}
  </label>
);

function draftKey(item: DraftState) {
  return JSON.stringify(item);
}

function countChars(value: string) {
  return Array.from(value.replace(/\s/g, '')).length;
}

function formatDate(value: string) {
  if (!value) return '';
  const normalized = value.replace(' ', 'T');
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function extensionOf(name: string) {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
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

function ensureExportable(draft: DraftState) {
  if (!draft.title.trim()) {
    Toast.warning('请先填写合同名称');
    return false;
  }
  if (!draft.content.trim()) {
    Toast.warning('请先填写合同正文');
    return false;
  }
  return true;
}

function safeFileName(value: string) {
  return (
    value
      .trim()
      .replace(/[\\/:*?"<>|]/g, '-')
      .replace(/\s+/g, ' ')
      .slice(0, 80) || '合同'
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isContractHeading(line: string) {
  const value = line.trim();
  return /^第[一二三四五六七八九十百零0-9]+[条章节]/.test(value) ||
    /^(甲方|乙方|鉴于|附件|签署页)[：:]?$/.test(value);
}

function previewLines(
  content: string,
  title: string
): Array<{ kind: 'heading' | 'body'; text: string }> {
  const lines = contractBodyLines(content, title);
  if (!lines.some((line) => line.trim())) return [];
  return lines.map((line) => ({
    kind: isContractHeading(line) ? 'heading' : 'body',
    text: line,
  }));
}

function contractBodyLines(content: string, title: string) {
  const lines = content.split('\n');
  const firstContentIndex = lines.findIndex((line) => line.trim());
  if (firstContentIndex < 0) return lines;
  const normalize = (value: string) =>
    value
      .replace(/^#+\s*/, '')
      .replace(/\s+/g, '')
      .replace(/[：:]$/, '');
  if (normalize(lines[firstContentIndex]) !== normalize(title)) {
    return lines;
  }
  lines.splice(firstContentIndex, 1);
  while (lines.length > 0 && !lines[0].trim()) lines.shift();
  return lines;
}

function isOCRImportError(error: unknown) {
  const message = errorText(error, '').toLowerCase();
  return message.includes('ocr') || message.includes('没有可直接提取的文字');
}

function buildPDFExportNode(draft: DraftState) {
  const node = document.createElement('div');
  node.style.position = 'fixed';
  node.style.left = '-12000px';
  node.style.top = '0';
  node.style.width = '794px';
  node.style.minHeight = '1123px';
  node.style.padding = '72px 82px 82px';
  node.style.boxSizing = 'border-box';
  node.style.background = '#ffffff';
  node.style.color = '#111827';
  node.style.fontFamily = '"Noto Serif SC","Songti SC",SimSun,serif';

  const title = document.createElement('h1');
  title.textContent = draft.title || '未命名合同';
  title.style.margin = '0 0 42px';
  title.style.textAlign = 'center';
  title.style.fontSize = '28px';
  title.style.letterSpacing = '0.08em';
  node.appendChild(title);

  contractBodyLines(draft.content, draft.title).forEach((line) => {
    const element = document.createElement(isContractHeading(line) ? 'h2' : 'p');
    element.textContent = line || '\u00a0';
    if (element.tagName === 'H2') {
      element.style.margin = '24px 0 12px';
      element.style.fontSize = '18px';
      element.style.lineHeight = '1.6';
    } else {
      element.style.margin = '0 0 10px';
      element.style.fontSize = '14px';
      element.style.lineHeight = '1.9';
      element.style.textAlign = 'justify';
      element.style.whiteSpace = 'pre-wrap';
      element.style.wordBreak = 'break-word';
    }
    node.appendChild(element);
  });
  return node;
}

export default ContractManagement;
