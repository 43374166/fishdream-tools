import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Button,
  Checkbox,
  Empty,
  Popconfirm,
  Progress,
  Select,
  Spin,
  Tag,
  Toast,
  Typography,
  Upload,
} from '@douyinfe/semi-ui';
import {
  IconCopy,
  IconDownload,
  IconDelete,
  IconFile,
  IconLock,
  IconMaximize,
  IconMinimize,
  IconRefresh,
  IconUpload,
} from '@douyinfe/semi-icons';
import type { BeforeUploadProps } from '@douyinfe/semi-ui/lib/es/upload';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { analyzeContract, analyzeContractText } from '@/api/AI';
import MarkdownView from '@/components/AI/MarkdownView';
import RiskBadge from '@/components/AI/RiskBadge';
import ContractAuditHistory from '@/pages/AI/History';
import { useFileUpload } from '@/features/ai/useFileUpload';
import { ocrCacheKey, recognizeFiles } from '@/features/ai/ocrEngine';
import { getToken } from '@/utils/storage';
import { JwtHelper } from '@/utils/jwt';
import { RootState } from '@/store/store';
import { refreshMembershipStatus } from '@/store/membershipSlice';
import { MembershipEntitlementCard } from '@/components/MembershipEntitlement';

const { Text } = Typography;

const CONTRACT_TYPES = [
  { label: '通用合同', value: '通用合同' },
  { label: '劳动合同', value: '劳动合同' },
  { label: '采购合同', value: '采购合同' },
  { label: '服务合同', value: '服务合同' },
  { label: '租赁合同', value: '租赁合同' },
  { label: '保密协议', value: '保密协议' },
];

const FOCUS_AREAS = [
  '付款与结算',
  '违约责任',
  '解除与终止',
  '争议解决',
  '责任限制',
  '权利义务平衡',
  '模糊表述',
  '前后矛盾',
];

const SUPPORTED_CONTRACT_EXT = ['pdf', 'docx', 'doc', 'txt', 'md'];
const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'bmp'];

const ContractReview: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const location = useLocation();
  const { status: membership } = useSelector(
    (state: RootState) => state.membership
  );
  const [initialSnapshot] = useState<ContractReviewSnapshot | null>(() =>
    loadContractSnapshot()
  );
  const [file, setFile] = useState<File | null>(null);
  const [uploaded, setUploaded] = useState<Api.System.FileInfo | null>(
    initialSnapshot?.uploaded ?? null
  );
  const [contractType, setContractType] = useState(
    initialSnapshot?.contractType ?? '通用合同'
  );
  const [focusAreas, setFocusAreas] = useState<string[]>(
    initialSnapshot?.focusAreas ?? [
      '付款与结算',
      '违约责任',
      '解除与终止',
      '争议解决',
    ]
  );
  const [result, setResult] = useState<Api.AI.ContractAnalyzeResponse | null>(
    initialSnapshot?.result ?? null
  );
  const [selectedIssue, setSelectedIssue] = useState<Api.AI.AnalysisIssue | null>(() => {
    const issues = initialSnapshot?.result?.analysis.issues ?? [];
    return (
      issues.find((issue) => issue.id === initialSnapshot?.selectedIssueId) ??
      issues[0] ??
      null
    );
  });
  const [riskFilter, setRiskFilter] = useState<'all' | Api.AI.RiskLevel>(
    initialSnapshot?.riskFilter ?? 'all'
  );
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [ocrProgress, setOcrProgress] = useState(0);
  const [resultTab, setResultTab] = useState<'issues' | 'report'>('issues');
  const searchParams = new URLSearchParams(location.search);
  const workspaceView =
    searchParams.get('view') === 'records' ? 'records' : 'audit';
  const isFullscreen = searchParams.get('fullscreen') === '1';
  const sourceRef = useRef<HTMLDivElement>(null);
  const { upload, progress: uploadProgress } = useFileUpload();

  useEffect(() => {
    dispatch(refreshMembershipStatus() as any);
  }, [dispatch]);

  type MembershipFeatureFlag = 'imageAuditRequired' | 'fullReportRequired';
  const isMember = Boolean(membership?.active);
  const featureBlocked = (feature: MembershipFeatureFlag) =>
    Boolean(membership?.features?.[feature] && !isMember);
  const quotaExhausted = Boolean(
    membership &&
      membership.monthlyQuota >= 0 &&
      membership.remainingAudits <= 0
  );
  const selectedImageBlocked = Boolean(
    file &&
      IMAGE_EXT.includes(extensionOf(file.name)) &&
      featureBlocked('imageAuditRequired')
  );
  const fullReportLocked = Boolean(
    result?.reportLocked || featureBlocked('fullReportRequired')
  );

  const requireFeature = (
    feature: MembershipFeatureFlag,
    label: string
  ) => {
    if (!featureBlocked(feature)) return true;
    Toast.warning(`${label}仅限会员使用`);
    return false;
  };

  const requireFullReport = () => {
    if (fullReportLocked) {
      Toast.warning('查看、复制和下载完整报告仅限会员使用');
      setResultTab('report');
      return false;
    }
    return true;
  };

  const filteredIssues = useMemo(() => {
    const issues = result?.analysis.issues ?? [];
    return riskFilter === 'all'
      ? issues
      : issues.filter((issue) => issue.severity === riskFilter);
  }, [result, riskFilter]);

  useEffect(() => {
    if (!result) return;
    saveContractSnapshot({
      version: 1,
      savedAt: Date.now(),
      uploaded,
      contractType,
      focusAreas,
      result,
      selectedIssueId: selectedIssue?.id ?? null,
      riskFilter,
    });
  }, [contractType, focusAreas, result, riskFilter, selectedIssue, uploaded]);

  const selectFile = (before: BeforeUploadProps) => {
    const next = before.file.fileInstance;
    if (!next) return false;
    const ext = extensionOf(next.name);
    if (![...SUPPORTED_CONTRACT_EXT, ...IMAGE_EXT].includes(ext)) {
      Toast.warning('合同审计仅支持 PDF、DOCX、DOC、TXT、MD 或图片');
      return false;
    }
    if (next.size > 100 * 1024 * 1024) {
      Toast.warning('文件不能超过 100MB');
      return false;
    }
    setFile(next);
    setUploaded(null);
    setOcrProgress(0);
    return false;
  };

  const ensureUploaded = async () => {
    if (uploaded) return uploaded;
    if (!file) throw new Error('请先选择合同文件');
    setStage('正在安全上传并保存原始文件');
    const info = await upload(file);
    setUploaded(info);
    return info;
  };

  const runReview = async () => {
    if (!file) {
      Toast.warning('请先选择合同文件');
      return;
    }
    if (
      IMAGE_EXT.includes(extensionOf(file.name)) &&
      !requireFeature('imageAuditRequired', '图片或扫描件合同审计')
    ) {
      return;
    }
    setBusy(true);
    setStage('正在上传文件');
    try {
      const info = await ensureUploaded();
      setStage('正在检查历史结果并准备审计');
      let response: {
        data: Api.AI.ContractAnalyzeResponse | null;
        error: unknown;
      } = await analyzeContract({
        fileId: Number(info.id),
        contractType,
        focusAreas,
        language: 'zh-CN',
      });
      if (response.error && isScannedDocumentError(response.error)) {
        response = await analyzeByOCR(info);
      }

      if (response.error || !response.data) {
        throw new Error(requestMessage(response.error));
      }
      setResult(response.data);
      const first = response.data.analysis.issues[0] ?? null;
      setSelectedIssue(first);
      setResultTab('issues');
      Toast.success(
        response.data.cached
          ? '检测到相同合同，已直接恢复历史审计结果'
          : '合同审计完成'
      );
      dispatch(refreshMembershipStatus() as any);
    } catch (error) {
      const message = errorMessage(error);
      Toast.error(message);
      if (
        message.includes('审计次数已用完') ||
        (message.includes('会员') && message.includes('仅限'))
      ) {
        dispatch(refreshMembershipStatus() as any);
      }
    } finally {
      setBusy(false);
      setStage('');
    }
  };

  const analyzeByOCR = async (info: Api.System.FileInfo) => {
    setStage('检测到扫描件，正在本地提取图片文字');
    const ocr = await recognizeFiles(
      [file as File],
      (progress, message) => {
        setOcrProgress(progress);
        setStage(message);
      },
      ocrCacheKey(info.fileHash)
    );
    if (ocr.text.trim().length < 20) {
      return {
        data: null,
        error: new Error('未能从图片或扫描件提取足够文字，请上传更清晰的合同文件'),
      };
    }
    setStage('文字提取完成，正在检查合同哈希');
    return analyzeContractText({
      fileId: Number(info.id),
      title: `合同审计 - ${info.fileName}`,
      text: ocr.text,
      contractType,
      focusAreas,
      language: 'zh-CN',
    });
  };

  const copyReport = async () => {
    if (!result) return;
    if (!requireFullReport()) return;
    try {
      await navigator.clipboard.writeText(result.task &&
        normalizeAuditText(await reportMarkdown(result)));
      Toast.success('审计报告已复制');
    } catch {
      Toast.error('复制失败，请使用下载报告');
    }
  };

  const downloadReport = async () => {
    if (!result) return;
    if (!requireFullReport()) return;
    const markdown = normalizeAuditText(await reportMarkdown(result));
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `contract-review-${result.task.id}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const focusIssue = (issue: Api.AI.AnalysisIssue) => {
    setSelectedIssue(issue);
    requestAnimationFrame(() => {
      sourceRef.current
        ?.querySelector('mark')
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  };

  const switchWorkspaceView = (view: 'audit' | 'records') => {
    const next = new URLSearchParams(location.search);
    if (view === 'records') next.set('view', 'records');
    else next.delete('view');
    const search = next.toString();
    navigate(
      {
        pathname: location.pathname,
        search: search ? `?${search}` : '',
      },
      { replace: true }
    );
  };

  const showFullReport = () => {
    setResultTab('report');
  };

  const toggleFullscreen = () => {
    const next = new URLSearchParams(location.search);
    if (isFullscreen) next.delete('fullscreen');
    else next.set('fullscreen', '1');
    const search = next.toString();
    navigate(
      {
        pathname: location.pathname,
        search: search ? `?${search}` : '',
      },
      { replace: true }
    );
  };

  const clearLocalReview = () => {
    clearContractSnapshot();
    setResult(null);
    setSelectedIssue(null);
    setUploaded(null);
    setFile(null);
    setRiskFilter('all');
    setResultTab('issues');
    Toast.success('本地保存的上次审计已清除');
  };

  return (
    <div className="ai-workspace">
      <header className="ai-workspace__header">
        <div className="ai-workspace__header-main">
          <span className="ai-workspace__title">
            {workspaceView === 'records' ? '审计记录' : '合同审计'}
          </span>
          <div className="ai-workspace__view-switch">
            <button
              type="button"
              className={workspaceView === 'audit' ? 'is-active' : ''}
              onClick={() => switchWorkspaceView('audit')}
            >
              审计工作台
            </button>
            <button
              type="button"
              className={workspaceView === 'records' ? 'is-active' : ''}
              onClick={() => switchWorkspaceView('records')}
            >
              审计记录
            </button>
          </div>
          <span className="ai-workspace__meta">
            {workspaceView === 'records'
              ? '当前账号的全部合同审计记录'
              : '原文、风险与报告联动'}
          </span>
        </div>
        <div className="ai-workspace__actions">
          <Button
            icon={isFullscreen ? <IconMinimize /> : <IconMaximize />}
            theme="borderless"
            onClick={toggleFullscreen}
          >
            {isFullscreen ? '退出全屏' : '进入全屏'}
          </Button>
          {workspaceView === 'audit' && result ? (
            <>
              <Tag color="blue">已本地保存</Tag>
              {result.cached ? (
                <Tag color="green">相同合同 · 已复用历史结果</Tag>
              ) : null}
              <Button icon={<IconCopy />} theme="borderless" onClick={copyReport}>
                复制
              </Button>
              <Button icon={<IconDownload />} theme="borderless" onClick={downloadReport}>
                下载报告
              </Button>
              <Button
                type="primary"
                icon={fullReportLocked ? <IconLock /> : undefined}
                onClick={showFullReport}
              >
                完整报告
              </Button>
              <Popconfirm
                title="确认清除本机保存的上次审计？"
                onConfirm={clearLocalReview}
              >
                <Button theme="borderless" type="danger" icon={<IconDelete />}>
                  清除本地记录
                </Button>
              </Popconfirm>
            </>
          ) : null}
        </div>
      </header>

      <div
        className={`ai-workspace__body${
          workspaceView === 'records' ? ' ai-workspace__body--records' : ''
        }`}
      >
        {workspaceView === 'records' ? (
          <ContractAuditHistory embedded />
        ) : (
        <div className="ai-contract-grid">
          <aside className="ai-panel ai-panel--subtle">
            <div className="ai-panel__head">
              <strong>审计设置</strong>
              {file ? (
                <Button
                  size="small"
                  theme="borderless"
                  icon={<IconRefresh />}
                  onClick={() => {
                    setFile(null);
                    setUploaded(null);
                  }}
                >
                  替换
                </Button>
              ) : null}
            </div>
            <div className="ai-panel__content ai-field-stack">
              <MembershipEntitlementCard
                className="ai-audit-entitlement"
                tone={
                  !membership
                    ? 'info'
                    : isMember
                      ? 'member'
                      : quotaExhausted || selectedImageBlocked
                        ? 'warning'
                        : 'free'
                }
                eyebrow="AI 审计权益"
                title={
                  !membership
                    ? '正在读取本月审计权益'
                    : membership.superadmin
                      ? '管理员账号 · 审计功能全部解锁'
                      : isMember
                        ? `${membership.planName || '会员'} · 审计权益已生效`
                        : '免费版 · 合同审计权益'
                }
                description={
                  !membership
                    ? '正在同步会员状态与本月可用额度…'
                    : isMember
                      ? membership.monthlyQuota === -1
                        ? '本月合同审计不限次数，按当前配置享受全部审计权益。'
                        : `本月审计剩余 ${membership.remainingAudits}/${membership.monthlyQuota} 次，按当前配置享受全部审计权益。`
                      : `本月已使用 ${membership.monthlyUsed}/${membership.monthlyQuota} 次，剩余 ${membership.remainingAudits} 次。开通会员可提升至每月 ${membership.features.memberMonthlyAuditQuota} 次。`
                }
                items={
                  membership
                    ? [
                        {
                          label: '本月额度',
                          value:
                            membership.monthlyQuota === -1
                              ? '不限次数'
                              : `${membership.remainingAudits}/${membership.monthlyQuota} 次`,
                          accent: true,
                        },
                        {
                          label: '图片 / 扫描件',
                          value: !membership.features.imageAuditRequired
                            ? '所有用户可用'
                            : isMember
                              ? '已解锁'
                              : '会员专享',
                        },
                        {
                          label: '完整报告',
                          value: !membership.features.fullReportRequired
                            ? '所有用户可用'
                            : isMember
                              ? '已解锁'
                              : '会员专享',
                        },
                        {
                          label: '记录保留',
                          value:
                            membership.historyRetentionDays === -1
                              ? '长期保留'
                              : membership.historyRetentionDays > 0
                                ? `最近 ${membership.historyRetentionDays} 天`
                                : '不保留',
                        },
                      ]
                    : undefined
                }
                notice={
                  quotaExhausted
                    ? isMember
                      ? '本月会员审计额度已用完，下月自动恢复；相同合同仍可直接复用历史结果。'
                      : `本月免费审计次数已用完，开通会员可提升至每月 ${membership?.features.memberMonthlyAuditQuota ?? 0} 次；相同合同仍可复用历史结果。`
                    : selectedImageBlocked
                      ? '当前文件为图片格式，图片 / 扫描件合同审计为会员专享；文本类合同仍可使用免费额度。'
                      : undefined
                }
                actionLabel="查看会员权益"
                onAction={() => navigate('/profile?tab=membership')}
              />

              {!file && result ? (
                <div className="ai-file-card">
                  <IconFile className="ai-file-card__icon" />
                  <div className="ai-file-card__info">
                    <span className="ai-file-card__name" title={result.task.fileName}>
                      {result.task.fileName || result.task.title}
                    </span>
                    <span className="ai-file-card__meta">
                      上次审计结果 · 已从本机恢复
                    </span>
                  </div>
                </div>
              ) : null}

              {file ? (
                <div className="ai-file-card">
                  <IconFile className="ai-file-card__icon" />
                  <div className="ai-file-card__info">
                    <span className="ai-file-card__name" title={file.name}>
                      {file.name}
                    </span>
                    <span className="ai-file-card__meta">
                      {formatSize(file.size)} · {extensionOf(file.name).toUpperCase()}
                    </span>
                  </div>
                </div>
              ) : (
                <Upload
                  accept=".pdf,.docx,.doc,.txt,.md,.png,.jpg,.jpeg,.webp"
                  showUploadList={false}
                  beforeUpload={selectFile}
                >
                  <div className="ai-upload-zone">
                    <IconUpload size="extra-large" />
                    <Text>选择或拖入合同文件</Text>
                    <Text type="tertiary" size="small">
                      PDF、DOCX、TXT、MD、图片 · 最大 100MB
                    </Text>
                  </div>
                </Upload>
              )}

              <div>
                <span className="ai-field-label">合同类型</span>
                <Select<string>
                  value={contractType}
                  optionList={CONTRACT_TYPES}
                  onChange={(value) => setContractType(String(value))}
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <span className="ai-field-label">重点关注</span>
                <Checkbox.Group
                  value={focusAreas}
                  onChange={(values) => setFocusAreas(values as string[])}
                  direction="vertical"
                >
                  {FOCUS_AREAS.map((item) => (
                    <Checkbox key={item} value={item}>
                      {item}
                    </Checkbox>
                  ))}
                </Checkbox.Group>
              </div>

              {(busy || uploadProgress > 0 || ocrProgress > 0) && (
                <div>
                  <Progress
                    percent={
                      ocrProgress > 0
                        ? ocrProgress
                        : stage.includes('上传')
                          ? uploadProgress
                          : 45
                    }
                    showInfo={false}
                    strokeWidth={5}
                  />
                  <Text type="tertiary" size="small" style={{ display: 'block', marginTop: 6 }}>
                    {stage || '处理中'}
                  </Text>
                </div>
              )}

              <Button
                block
                theme="solid"
                type="primary"
                loading={busy}
                disabled={!file}
                onClick={runReview}
              >
                {result ? '重新审计' : '开始智能审计'}
              </Button>
              <Text type="tertiary" size="small">
                AI 结果仅供审阅参考，不替代执业律师意见。
              </Text>
            </div>
          </aside>

          <main className="ai-panel ai-panel--source">
            <div className="ai-panel__head">
              <strong>合同原文</strong>
              <Text type="tertiary" size="small">
                {result?.extractedText ? `${result.extractedText.length.toLocaleString()} 字符` : '等待解析'}
              </Text>
            </div>
            <div className="ai-source-scroll" ref={sourceRef}>
              {busy ? (
                <div className="ai-empty-workspace">
                  <Spin tip={stage} size="large" />
                </div>
              ) : result?.extractedText ? (
                <article className="ai-document-sheet">
                  <div className="ai-document-sheet__head">
                    <div>
                      <span className="ai-document-sheet__eyebrow">CONTRACT TEXT</span>
                      <strong>{result.task.fileName || '合同正文'}</strong>
                    </div>
                    {selectedIssue?.clauseTitle ? (
                      <Tag color="orange" size="small">
                        当前定位：{selectedIssue.clauseTitle}
                      </Tag>
                    ) : null}
                  </div>
                  <div className="ai-document">
                    {renderContractDocument(result.extractedText, selectedIssue)}
                  </div>
                </article>
              ) : (
                <div className="ai-empty-workspace">
                  <div className="ai-empty-workspace__inner">
                    <Empty
                      title="合同原文将在这里显示"
                      description="扫描 PDF 与图片会在本地提取文字，再进入 AI 审计"
                    />
                  </div>
                </div>
              )}
            </div>
          </main>

          <aside className="ai-panel ai-panel--result">
            <div className="ai-panel__head">
              <div className="ai-result-heading">
                <strong>AI 审计结果</strong>
                {result ? (
                  <div className="ai-result-tabs">
                    <button
                      type="button"
                      className={resultTab === 'issues' ? 'is-active' : ''}
                      onClick={() => setResultTab('issues')}
                    >
                      风险审查
                    </button>
                    <button
                      type="button"
                      className={`${resultTab === 'report' ? 'is-active' : ''} ${
                        fullReportLocked ? 'is-locked' : ''
                      }`.trim()}
                      onClick={showFullReport}
                    >
                      {fullReportLocked ? <IconLock /> : null}
                      完整报告
                    </button>
                  </div>
                ) : null}
              </div>
              {result ? (
                <Button
                  size="small"
                  theme="borderless"
                  onClick={
                    resultTab === 'issues'
                      ? showFullReport
                      : () => setResultTab('issues')
                  }
                >
                  {resultTab === 'issues' ? '查看报告' : '返回风险'}
                </Button>
              ) : null}
            </div>
            {result ? (
              resultTab === 'issues' ? (
                <div className="ai-result-scroll">
                  <div className="ai-risk-summary">
                    <div>
                      <RiskBadge level={result.analysis.overallRisk} />
                      <Text
                        type="tertiary"
                        size="small"
                        style={{ display: 'block', marginTop: 10, lineHeight: 1.65 }}
                      >
                        {result.analysis.summary}
                      </Text>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="ai-risk-score">
                        {result.analysis.score}
                        <small> / 100</small>
                      </span>
                    </div>
                  </div>

                  <div className="ai-risk-filter">
                    <div className="ai-history-filters">
                      {(['all', 'high', 'medium', 'low'] as const).map((level) => (
                        <Button
                          key={level}
                          size="small"
                          theme={riskFilter === level ? 'solid' : 'borderless'}
                          type={riskFilter === level ? 'primary' : 'tertiary'}
                          onClick={() => setRiskFilter(level)}
                        >
                          {level === 'all'
                            ? `全部 ${result.analysis.issues.length}`
                            : level === 'high'
                              ? '高风险'
                              : level === 'medium'
                                ? '中风险'
                                : '低风险'}
                        </Button>
                      ))}
                    </div>
                  </div>

                  <div className="ai-risk-list">
                    {filteredIssues.map((issue) => (
                      <div
                        key={issue.id}
                        className={`ai-risk-item ${
                          selectedIssue?.id === issue.id ? 'ai-risk-item--active' : ''
                        }`}
                        onClick={() => focusIssue(issue)}
                      >
                        <div className="ai-risk-item__top">
                          <span className="ai-risk-item__title">
                            {issue.id}. {issue.clauseTitle || issue.category || '风险条款'}
                          </span>
                          <RiskBadge level={issue.severity} compact />
                        </div>
                        <span className="ai-risk-item__meta">
                          {issue.location || issue.category}
                          {issue.page > 0 ? ` · 第 ${issue.page} 页` : ''}
                        </span>
                      </div>
                    ))}
                  </div>

                  {selectedIssue ? (
                    <div className="ai-panel__content ai-issue-detail">
                      <IssueBlock label="原文摘录" value={selectedIssue.original} original />
                      <IssueBlock label="问题说明" value={selectedIssue.problem} />
                      <IssueBlock label="潜在风险" value={selectedIssue.risk} />
                      <IssueBlock label="修改建议" value={selectedIssue.suggestion} />
                      {selectedIssue.suggestedClause ? (
                        <IssueBlock label="参考条款" value={selectedIssue.suggestedClause} />
                      ) : null}
                      {selectedIssue.legalBasis ? (
                        <IssueBlock label="法律方向" value={selectedIssue.legalBasis} />
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : fullReportLocked ? (
                <div className="ai-panel__content">
                  <Empty
                    title="完整报告为会员专享"
                    description={`风险审查结果仍可查看，开通会员后可查看、复制和下载完整报告${
                      membership?.features?.memberMonthlyAuditQuota
                        ? `，并将合同审计额度提升至每月 ${membership.features.memberMonthlyAuditQuota} 次。`
                        : '。'
                    }`}
                  >
                    <Button
                      type="primary"
                      onClick={() => navigate('/profile?tab=membership')}
                    >
                      查看会员权益
                    </Button>
                  </Empty>
                </div>
              ) : (
                <div className="ai-report-scroll">
                  <div className="ai-report-view__head">
                    <div>
                      <span className="ai-document-sheet__eyebrow">AUDIT REPORT</span>
                      <h3>{normalizeAuditText(result.task.title)}</h3>
                    </div>
                    <div className="ai-report-view__actions">
                      <Button size="small" icon={<IconCopy />} onClick={copyReport}>
                        复制
                      </Button>
                      <Button
                        size="small"
                        icon={<IconDownload />}
                        onClick={downloadReport}
                      >
                        下载
                      </Button>
                    </div>
                  </div>
                  <div className="ai-report-paper">
                    <MarkdownView
                      content={normalizeAuditText(result.task.reportMarkdown || '')}
                    />
                  </div>
                </div>
              )
            ) : (
              <div className="ai-panel__content">
                <Empty
                  title="等待审计"
                  description="上传合同并开始审计后，风险条款会按等级集中展示。"
                />
              </div>
            )}
          </aside>
        </div>
        )}
      </div>
    </div>
  );
};

const IssueBlock: React.FC<{ label: string; value: string; original?: boolean }> = ({
  label,
  value,
  original,
}) => (
  <div className={`ai-issue-block${original ? ' ai-issue-block--original' : ''}`}>
    <span className="ai-issue-block__label">{label}</span>
    <p>{value || '-'}</p>
  </div>
);

function highlightDocument(text: string, issue: Api.AI.AnalysisIssue | null) {
  const original = issue?.original?.trim();
  if (!original) return text;
  const index = text.indexOf(original);
  if (index < 0) return text;
  return (
    <>
      {text.slice(0, index)}
      <mark>{original}</mark>
      {text.slice(index + original.length)}
    </>
  );
}

function normalizeAuditText(text: string) {
  return text.replace(/合同审查/g, '合同审计');
}

interface ContractDocumentBlock {
  kind: 'heading' | 'paragraph';
  text: string;
}

const ARTICLE_HEADING_RE = /^第[一二三四五六七八九十百零〇两0-9]+条/;
const NUMBER_MARKER_RE = /^\d+\s*[.、)．]$/;
const FIELD_LINE_RE =
  /^(甲方|乙方|地址|住所|身份证号|联系方式|电话|传真|邮箱|法定代表人|联系人|统一社会信用代码|日期|签署日期|签订日期|盖章|签字)[^。；]{0,24}：$/;
const SECTION_HEADING_RE =
  /^(附件[一二三四五六七八九十0-9]*|[一二三四五六七八九十]+、|[（(][一二三四五六七八九十]+[）)])/;

function isStructuralDocumentLine(line: string) {
  return (
    ARTICLE_HEADING_RE.test(line) ||
    NUMBER_MARKER_RE.test(line) ||
    FIELD_LINE_RE.test(line) ||
    SECTION_HEADING_RE.test(line)
  );
}

function isLikelyArticleTitle(line: string) {
  return (
    line.length > 0 &&
    line.length <= 22 &&
    !isStructuralDocumentLine(line) &&
    !/[，。；：！？,.;:!?]/.test(line)
  );
}

function isLikelyStandaloneHeading(line: string, next?: string) {
  return Boolean(
    next &&
      line.length > 0 &&
      line.length <= 32 &&
      !isStructuralDocumentLine(line) &&
      !/[，。；：！？,.;:!?]/.test(line) &&
      (NUMBER_MARKER_RE.test(next) ||
        ((ARTICLE_HEADING_RE.test(next) || FIELD_LINE_RE.test(next)) &&
          !/[）)\]】》”’]$/.test(line)))
  );
}

function isLikelyFieldValue(line: string) {
  return /^[_＿\s]+$/.test(line) || /^[\d年月日_＿\s.\-:/]+$/.test(line);
}

function joinDocumentFragments(parts: string[]) {
  return parts.reduce((result, part) => {
    const next = part.trim();
    if (!next) return result;
    if (!result) return next;
    if (NUMBER_MARKER_RE.test(result)) return `${result} ${next}`;
    if (
      /^[，。；：、！？·”’）】》%＿_]/.test(next) ||
      /[（【《“‘]$/.test(result)
    ) {
      return result + next;
    }
    if (/[A-Za-z0-9]$/.test(result) && /^[A-Za-z0-9]/.test(next)) {
      return `${result} ${next}`;
    }
    return result + next;
  }, '');
}

function buildContractDocumentBlocks(text: string): ContractDocumentBlock[] {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const blocks: ContractDocumentBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (ARTICLE_HEADING_RE.test(line)) {
      let heading = line;
      if (index + 1 < lines.length && isLikelyArticleTitle(lines[index + 1])) {
        heading += ` ${lines[++index]}`;
      }
      blocks.push({ kind: 'heading', text: heading });
      index += 1;
      continue;
    }

    if (SECTION_HEADING_RE.test(line)) {
      blocks.push({ kind: 'heading', text: line });
      index += 1;
      continue;
    }

    if (isLikelyStandaloneHeading(line, lines[index + 1])) {
      blocks.push({ kind: 'heading', text: line });
      index += 1;
      continue;
    }

    if (FIELD_LINE_RE.test(line)) {
      const parts = [line];
      while (
        index + 1 < lines.length &&
        !isStructuralDocumentLine(lines[index + 1]) &&
        isLikelyFieldValue(lines[index + 1])
      ) {
        parts.push(lines[++index]);
      }
      blocks.push({
        kind: 'paragraph',
        text: joinDocumentFragments(parts),
      });
      index += 1;
      continue;
    }

    if (NUMBER_MARKER_RE.test(line)) {
      const parts = [line];
      index += 1;
      while (
        index < lines.length &&
        !NUMBER_MARKER_RE.test(lines[index]) &&
        !ARTICLE_HEADING_RE.test(lines[index]) &&
        !FIELD_LINE_RE.test(lines[index]) &&
        !isLikelyStandaloneHeading(lines[index], lines[index + 1])
      ) {
        parts.push(lines[index]);
        index += 1;
      }
      blocks.push({
        kind: 'paragraph',
        text: joinDocumentFragments(parts),
      });
      continue;
    }

    const parts: string[] = [];
    while (
      index < lines.length &&
      (parts.length === 0 ||
        (!isStructuralDocumentLine(lines[index]) &&
          !isLikelyStandaloneHeading(lines[index], lines[index + 1])))
    ) {
      parts.push(lines[index]);
      index += 1;
    }
    blocks.push({
      kind: 'paragraph',
      text: joinDocumentFragments(parts),
    });
  }

  return blocks;
}

function renderContractDocument(
  text: string,
  selectedIssue: Api.AI.AnalysisIssue | null
) {
  return buildContractDocumentBlocks(text).map((block, index) => {
    const content = highlightDocument(block.text, selectedIssue);
    return block.kind === 'heading' ? (
      <h4 className="ai-document__heading" key={`${block.kind}-${index}`}>
        {content}
      </h4>
    ) : (
      <p className="ai-document__paragraph" key={`${block.kind}-${index}`}>
        {content}
      </p>
    );
  });
}

async function reportMarkdown(result: Api.AI.ContractAnalyzeResponse) {
  if (result.task.reportMarkdown) return result.task.reportMarkdown;
  const lines = [
    `# ${result.task.title}`,
    '',
    `> ${result.analysis.disclaimer}`,
    '',
    `- 综合风险：${result.analysis.overallRisk}`,
    `- 风险评分：${result.analysis.score}/100`,
    '',
    result.analysis.summary,
  ];
  return lines.join('\n');
}

function extensionOf(name: string) {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

interface ContractReviewSnapshot {
  version: 1;
  savedAt: number;
  uploaded: Api.System.FileInfo | null;
  contractType: string;
  focusAreas: string[];
  result: Api.AI.ContractAnalyzeResponse;
  selectedIssueId: string | null;
  riskFilter: 'all' | Api.AI.RiskLevel;
}

const CONTRACT_SNAPSHOT_PREFIX = 'fishdream:contract-review:v1:';

function contractSnapshotKey(): string | null {
  const token = getToken();
  if (!token) return null;
  try {
    const rawToken = token.replace(/^Bearer\s+/i, '');
    const payload = JwtHelper.decode(rawToken);
    const userScope = payload.userId ?? payload.sub;
    return userScope ? `${CONTRACT_SNAPSHOT_PREFIX}${String(userScope)}` : null;
  } catch {
    return null;
  }
}

function loadContractSnapshot(): ContractReviewSnapshot | null {
  const key = contractSnapshotKey();
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ContractReviewSnapshot>;
    if (
      parsed.version !== 1 ||
      !parsed.result ||
      !parsed.result.task ||
      !parsed.result.analysis
    ) {
      return null;
    }
    return {
      version: 1,
      savedAt: Number(parsed.savedAt) || 0,
      uploaded: parsed.uploaded ?? null,
      contractType: parsed.contractType || '通用合同',
      focusAreas: Array.isArray(parsed.focusAreas)
        ? parsed.focusAreas
        : ['付款与结算', '违约责任', '解除与终止', '争议解决'],
      result: parsed.result,
      selectedIssueId: parsed.selectedIssueId ?? null,
      riskFilter:
        parsed.riskFilter === 'high' ||
        parsed.riskFilter === 'medium' ||
        parsed.riskFilter === 'low'
          ? parsed.riskFilter
          : 'all',
    };
  } catch {
    return null;
  }
}

function saveContractSnapshot(snapshot: ContractReviewSnapshot) {
  const key = contractSnapshotKey();
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(snapshot));
  } catch (error) {
    console.warn('保存合同审计本地快照失败', error);
  }
}

function clearContractSnapshot() {
  const key = contractSnapshotKey();
  if (key) localStorage.removeItem(key);
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function requestMessage(error: unknown) {
  if (!error) return '请求失败';
  const candidate = error as {
    message?: string;
    response?: { data?: { msg?: string } };
  };
  return candidate.response?.data?.msg || candidate.message || '请求失败';
}

function isScannedDocumentError(error: unknown) {
  return requestMessage(error).includes('OCR') || requestMessage(error).includes('扫描件');
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : requestMessage(error);
}

export default ContractReview;
