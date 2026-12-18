import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store/store';
import PlanPalettePicker from '../PhotoPlan/components/PlanPalettePicker';
import { getPlanTextPalette, usePhotoPlanTheme } from '../PhotoPlan/usePhotoPlanTheme';
import { downloadBlob } from '../PhotoPlan/imageTools';
import { AiEntitlementHint } from '@/components/MembershipEntitlement';
import ChartCard from './ChartCard';
import { analyzeDataWithAiApi, profilesToAiColumns } from './api';
import {
  analyzeDataset,
  applyDataFilters,
  buildChartData,
  exportRowsAsCsv,
  formatNumber,
  toNumber,
} from './analysis';
import { parseDataFile } from './parser';
import { createGrowthSample, createOpsSample, createSalesSample } from './samples';
import type {
  Aggregation,
  AiAnalysisResult,
  AnalysisResult,
  ChartSpec,
  ChartType,
  DataFilter,
  Dataset,
  Finding,
} from './types';
import './data-analysis.scss';

type TabKey = 'dashboard' | 'table' | 'profile' | 'ai';

const TYPE_LABELS: Record<string, string> = {
  number: '数值',
  date: '日期',
  category: '分类',
  text: '文本',
  boolean: '布尔',
};

const FILTER_OPERATORS: Array<{ value: DataFilter['operator']; label: string }> = [
  { value: 'contains', label: '包含' },
  { value: 'equals', label: '等于' },
  { value: 'gt', label: '大于' },
  { value: 'gte', label: '大于等于' },
  { value: 'lt', label: '小于' },
  { value: 'lte', label: '小于等于' },
];

function downloadText(text: string, fileName: string) {
  downloadBlob(new Blob([text], { type: 'text/csv;charset=utf-8' }), fileName);
}

function findingTone(type: Finding['type']): string {
  if (type === 'positive') return 'is-positive';
  if (type === 'warning') return 'is-warning';
  if (type === 'insight') return 'is-insight';
  return 'is-neutral';
}

const DataAnalysisPage: React.FC = () => {
  const dark = useSelector((state: RootState) => state.theme.theme) === 'dark';
  const { paletteId, setPaletteId } = usePhotoPlanTheme();
  const palette = getPlanTextPalette(paletteId);
  const accent = dark ? palette.darkAccent : palette.lightAccent;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);

  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [charts, setCharts] = useState<ChartSpec[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [loadingFile, setLoadingFile] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState('');

  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderTitle, setBuilderTitle] = useState('');
  const [builderType, setBuilderType] = useState<ChartType>('bar');
  const [builderX, setBuilderX] = useState('');
  const [builderY, setBuilderY] = useState('');
  const [builderAgg, setBuilderAgg] = useState<Aggregation>('sum');
  const [builderHistogram, setBuilderHistogram] = useState(false);

  const [search, setSearch] = useState('');
  const [filterColumn, setFilterColumn] = useState('');
  const [filterOperator, setFilterOperator] = useState<DataFilter['operator']>('contains');
  const [filterValue, setFilterValue] = useState('');
  const [filters, setFilters] = useState<DataFilter[]>([]);
  const [sortCol, setSortCol] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const [focusQuestion, setFocusQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<AiAnalysisResult | null>(null);
  const [aiError, setAiError] = useState('');

  const loadDataset = useCallback((next: Dataset, nextWarnings: string[] = []) => {
    const result = analyzeDataset(next);
    setDataset(next);
    setAnalysis(result);
    setCharts(result.suggestions);
    setWarnings(nextWarnings);
    setError('');
    setActiveTab('dashboard');
    setSearch('');
    setFilters([]);
    setFilterColumn(next.columns[0] || '');
    setFilterValue('');
    setSortCol('');
    setPage(1);
    setAiResult(null);
    setAiError('');
    setBuilderOpen(false);
  }, []);

  const handleFile = useCallback(async (file: File) => {
    setLoadingFile(true);
    setError('');
    try {
      const parsed = await parseDataFile(file);
      loadDataset(parsed.dataset, parsed.warnings);
    } catch (err) {
      setError(err instanceof Error ? err.message : '文件解析失败，请检查文件格式');
    } finally {
      setLoadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }, [loadDataset]);

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragActive(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const filteredRows = useMemo(() => {
    if (!dataset) return [];
    return applyDataFilters(dataset.rows, filters, search);
  }, [dataset, filters, search]);

  const sortedRows = useMemo(() => {
    if (!sortCol) return filteredRows;
    const copy = [...filteredRows];
    const profile = analysis?.profiles.find((p) => p.name === sortCol);
    copy.sort((a, b) => {
      const av = a[sortCol];
      const bv = b[sortCol];
      let result: number;
      if (profile?.type === 'number') {
        const an = toNumber(av);
        const bn = toNumber(bv);
        result = (Number.isFinite(an) ? an : -Infinity) - (Number.isFinite(bn) ? bn : -Infinity);
      } else {
        result = String(av ?? '').localeCompare(String(bv ?? ''), 'zh-CN', { numeric: true });
      }
      return sortDir === 'asc' ? result : -result;
    });
    return copy;
  }, [filteredRows, sortCol, sortDir, analysis]);

  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const pageRows = sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const chartViews = useMemo(() => {
    if (!dataset) return [];
    return charts.map((spec) => ({ spec, data: buildChartData(dataset, spec) }));
  }, [dataset, charts]);

  const addAiChart = (idea: AiAnalysisResult['chartIdeas'][number]) => {
    if (!dataset || !analysis) return;
    const columnNames = new Set(dataset.columns);
    const needsY = idea.type === 'scatter' || idea.aggregation !== 'count';
    if (!columnNames.has(idea.x) || (needsY && !columnNames.has(idea.y))) {
      setAiError(`AI 建议的图表引用了当前数据中不存在的字段：${idea.x}${idea.y ? ` / ${idea.y}` : ''}`);
      return;
    }
    const spec: ChartSpec = {
      id: `ai_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      title: idea.title || `${idea.x} × ${idea.y}`,
      type: idea.type,
      x: idea.x,
      y: idea.y,
      aggregation: idea.aggregation,
      reason: idea.reason,
    };
    setCharts((items) => [...items, spec]);
    setAiError('');
    setActiveTab('dashboard');
  };

  const runAi = async () => {
    if (!dataset || !analysis) return;
    setAiLoading(true);
    setAiError('');
    setActiveTab('ai');
    try {
      const response = await analyzeDataWithAiApi({
        fileName: dataset.fileName,
        focusQuestion: focusQuestion.trim(),
        columns: profilesToAiColumns(analysis.profiles),
        metrics: analysis.metrics,
        sampleRows: dataset.rows.slice(0, 30),
        localFindings: analysis.findings.map((f) => `${f.title}：${f.detail}`),
      });
      if (!response.data) throw response.error || new Error('AI 分析失败');
      setAiResult(response.data);
    } catch (err) {
      const message =
        (err as any)?.response?.data?.msg ||
        (err instanceof Error ? err.message : 'AI 分析失败，请稍后重试');
      setAiError(message);
    } finally {
      setAiLoading(false);
    }
  };

  const buildCustomChart = () => {
    if (!dataset || !builderX) return;
    const histogram = builderHistogram && builderType === 'bar' && !builderY;
    const needsY = builderType === 'scatter' || (builderAgg !== 'count' && !histogram);
    if (needsY && !builderY) {
      setError('请选择 Y 轴指标，或将聚合方式改为“计数”');
      return;
    }
    const spec: ChartSpec = {
      id: `custom_${Date.now().toString(36)}`,
      title: builderTitle.trim() || `${builderType === 'pie' ? '占比' : builderType === 'line' ? '趋势' : '对比'}：${builderY || builderX}`,
      type: builderType,
      x: builderX,
      y: builderY,
      aggregation: histogram ? 'count' : builderAgg,
      histogram,
      reason: histogram ? '数值区间频次分布' : `${builderX}${builderY ? ` × ${builderY}` : ''}`,
    };
    setCharts((items) => [...items, spec]);
    setBuilderOpen(false);
    setBuilderTitle('');
    setError('');
  };

  const openBuilder = () => {
    if (!dataset) return;
    const defaultX = analysis?.profiles.find((p) => p.type === 'category' || p.type === 'date')?.name || dataset.columns[0];
    const defaultY = analysis?.profiles.find((p) => p.type === 'number')?.name || dataset.columns[1] || dataset.columns[0];
    setBuilderX(defaultX);
    setBuilderY(defaultY);
    setBuilderType('bar');
    setBuilderAgg('sum');
    setBuilderHistogram(false);
    setBuilderTitle('');
    setBuilderOpen(true);
  };

  const applyFilter = () => {
    if (!filterColumn || !filterValue.trim()) return;
    setFilters((items) => [...items, { column: filterColumn, operator: filterOperator, value: filterValue.trim() }]);
    setFilterValue('');
    setPage(1);
  };

  const sortBy = (column: string) => {
    if (sortCol === column) setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    else {
      setSortCol(column);
      setSortDir('desc');
    }
  };

  const tabs: Array<{ key: TabKey; label: string; badge?: string }> = [
    { key: 'dashboard', label: '数据看板', badge: String(charts.length) },
    { key: 'table', label: '数据明细', badge: String(filteredRows.length) },
    { key: 'profile', label: '字段画像', badge: String(dataset?.columns.length || 0) },
    { key: 'ai', label: 'AI 洞察', badge: aiResult ? 'AI' : undefined },
  ];

  return (
    <div
      className="pp-page pp-page--workspace da-page"
      onDragEnter={(e) => { e.preventDefault(); dragDepthRef.current++; setDragActive(true); }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => { e.preventDefault(); dragDepthRef.current = Math.max(0, dragDepthRef.current - 1); if (!dragDepthRef.current) setDragActive(false); }}
      onDrop={onDrop}
    >
      <header className="da-topbar">
        <div className="da-brand">
          <span className="pp-brand-mark">DA</span>
          <div><span className="pp-eyebrow">DATA LENS / 本地智能分析</span><h1>数据分析工作台</h1></div>
        </div>
        {dataset && (
          <div className="da-file-meta">
            <strong>{dataset.fileName}</strong>
            <span>{dataset.rows.length.toLocaleString()} 行 × {dataset.columns.length} 列 · 浏览器本地解析</span>
          </div>
        )}
        <div className="da-topbar__actions">
          <PlanPalettePicker paletteId={paletteId} onChange={setPaletteId} compact />
          {dataset && (
            <>
              <button type="button" className="pp-button is-ghost" onClick={() => fileInputRef.current?.click()}>更换文件</button>
              <button type="button" className="pp-button is-primary" disabled={aiLoading} onClick={() => void runAi()}>{aiLoading ? 'AI 分析中…' : 'AI 深度分析'}</button>
            </>
          )}
        </div>
      </header>

      <input ref={fileInputRef} type="file" hidden accept=".xlsx,.csv,.tsv,.txt,.json" onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); }} />

      {dragActive && (
        <div className="da-drop-overlay">
          <div><span className="pp-brand-mark">DA</span><h2>松开鼠标，开始本地分析</h2><p>支持 .xlsx / .csv / .tsv / .json，原始文件不会上传服务器</p></div>
        </div>
      )}

      <main className="da-scroll">
        {!dataset ? (
          <section className="da-empty">
            <div className="da-empty__hero">
              <span className="pp-eyebrow">UPLOAD · PROFILE · VISUALIZE · INSIGHT</span>
              <h1>把表格拖进来，<br />让数据自己<em>讲故事</em>。</h1>
              <p>自动识别字段类型、缺失值、重复行、异常值、趋势、构成与相关性；使用 ECharts 生成可交互图表，并可选择让 AI 结合统计摘要做深度分析。</p>
            </div>
            <button type="button" className="da-dropzone" disabled={loadingFile} onClick={() => fileInputRef.current?.click()}>
              <span className="da-dropzone__icon">＋</span>
              <strong>{loadingFile ? '正在解析文件…' : '点击选择，或把 Excel / CSV 拖到这里'}</strong>
              <small>支持 .xlsx、.csv、.tsv、.txt、.json · 最大 30MB · 最多读取 5 万行</small>
              <span className="da-dropzone__privacy">浏览器本地解析，原始数据不会发送到服务器</span>
            </button>
            {error && <div className="pp-alert is-danger da-empty__error">{error}</div>}
            <div className="da-sample-section">
              <div className="pp-section-heading"><div><span className="pp-eyebrow">TRY A SAMPLE</span><h2>没有数据？先体验示例</h2></div><p>点击任意示例即可立即生成 KPI、洞察、ECharts 看板和 AI 分析。</p></div>
              <div className="da-sample-grid">
                {[
                  { title: '区域销售分析', desc: '月份、区域、品类、销售额、利润、客单价与满意度', tag: '74 行 · 9 字段', make: createSalesSample },
                  { title: '用户增长日报', desc: '渠道、新增、活跃、次日留存、付费率与收入趋势', tag: '60 行 · 7 字段', make: createGrowthSample },
                  { title: '门店运营分析', desc: '门店、产品、转化率、订单、销售额与评价分', tag: '20 行 · 8 字段', make: createOpsSample },
                ].map((sample, index) => (
                  <button key={sample.title} type="button" className={`da-sample-card da-sample-card--${index}`} onClick={() => loadDataset(sample.make())}>
                    <span className="pp-mono">SAMPLE 0{index + 1}</span><h3>{sample.title}</h3><p>{sample.desc}</p><footer><small>{sample.tag}</small><b>开始分析 →</b></footer>
                  </button>
                ))}
              </div>
            </div>
            <div className="da-feature-row">
              <div><b>01</b><strong>自动数据画像</strong><span>识别数值、日期、分类与文本字段</span></div>
              <div><b>02</b><strong>本地即时洞察</strong><span>趋势、Top 贡献、相关性、异常与质量</span></div>
              <div><b>03</b><strong>ECharts 可视化</strong><span>折线、柱状、环形占比、散点与直方图</span></div>
              <div><b>04</b><strong>可选 AI 深度分析</strong><span>只发送统计摘要和最多 30 行样例</span></div>
            </div>
          </section>
        ) : analysis && (
          <>
            {warnings.length > 0 && <div className="da-warning-bar">{warnings.join('；')}</div>}
            {error && <div className="pp-alert is-danger da-inline-error">{error}</div>}

            <section className="da-kpi-grid">
              <article><span>数据规模</span><strong>{analysis.metrics.rows.toLocaleString()}</strong><small>行 × {analysis.metrics.columns} 列</small></article>
              <article><span>数值字段</span><strong>{analysis.metrics.numericColumns}</strong><small>分类 {analysis.metrics.categoryColumns} · 日期 {analysis.metrics.dateColumns}</small></article>
              <article className={analysis.metrics.missingRate > 0.1 ? 'is-warning' : ''}><span>缺失率</span><strong>{(analysis.metrics.missingRate * 100).toFixed(2)}%</strong><small>{analysis.metrics.missingCells.toLocaleString()} 个空值</small></article>
              <article className={analysis.metrics.duplicateRows > 0 ? 'is-warning' : ''}><span>完全重复行</span><strong>{analysis.metrics.duplicateRows.toLocaleString()}</strong><small>{analysis.metrics.duplicateRows ? '建议清洗或去重' : '未发现重复'}</small></article>
              {analysis.metrics.numeric[0] && (
                <article className="is-accent"><span>{analysis.metrics.numeric[0].column} 合计</span><strong>{formatNumber(analysis.metrics.numeric[0].sum, true)}</strong><small>均值 {formatNumber(analysis.metrics.numeric[0].mean)} · 最大 {formatNumber(analysis.metrics.numeric[0].max, true)}</small></article>
              )}
              {analysis.metrics.numeric[1] && (
                <article><span>{analysis.metrics.numeric[1].column} 均值</span><strong>{formatNumber(analysis.metrics.numeric[1].mean)}</strong><small>中位数 {formatNumber(analysis.metrics.numeric[1].median)}</small></article>
              )}
            </section>

            <nav className="da-tabs" aria-label="数据分析视图">
              {tabs.map((tab) => (
                <button key={tab.key} type="button" className={activeTab === tab.key ? 'is-active' : ''} onClick={() => setActiveTab(tab.key)}>
                  {tab.label}{tab.badge && <span>{tab.badge}</span>}
                </button>
              ))}
            </nav>

            {activeTab === 'dashboard' && (
              <div className="da-dashboard">
                <section className="da-insights-panel">
                  <header><div><span className="pp-eyebrow">LOCAL INSIGHTS / 自动洞察</span><h2>数据自动分析</h2></div><span className="da-local-badge">本地实时计算</span></header>
                  <div className="da-finding-grid">
                    {analysis.findings.map((finding) => (
                      <article key={finding.id} className={`da-finding-card ${findingTone(finding.type)}`}>
                        <span className="da-finding-dot" />
                        <div><h3>{finding.title}</h3><p>{finding.detail}</p>{finding.evidence && <small>{finding.evidence}</small>}</div>
                      </article>
                    ))}
                  </div>
                </section>

                <div className="da-chart-toolbar">
                  <div><span className="pp-eyebrow">ECHARTS DASHBOARD</span><h2>可视化看板</h2></div>
                  <div><button type="button" className="pp-button is-primary" onClick={openBuilder}>＋ 自定义图表</button><button type="button" className="pp-button is-ghost" onClick={() => setCharts(analysis.suggestions)}>恢复推荐图表</button></div>
                </div>

                {builderOpen && (
                  <section className="da-builder">
                    <div className="da-builder__head"><div><span className="pp-eyebrow">CHART BUILDER</span><h3>自定义图表</h3></div><button type="button" className="pp-icon-button" onClick={() => setBuilderOpen(false)}>×</button></div>
                    <div className="da-builder__grid">
                      <label className="pp-field"><span>图表标题</span><input value={builderTitle} onChange={(e) => setBuilderTitle(e.target.value)} placeholder="留空自动生成" /></label>
                      <label className="pp-field"><span>图表类型</span><select value={builderType} onChange={(e) => setBuilderType(e.target.value as ChartType)}><option value="bar">柱状图</option><option value="line">折线图</option><option value="pie">占比环形图</option><option value="scatter">散点图</option></select></label>
                      <label className="pp-field"><span>X 轴 / 维度</span><select value={builderX} onChange={(e) => setBuilderX(e.target.value)}>{dataset.columns.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
                      <label className="pp-field"><span>Y 轴 / 指标</span><select value={builderY} onChange={(e) => setBuilderY(e.target.value)}><option value="">无（仅计数/直方图）</option>{dataset.columns.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
                      <label className="pp-field"><span>聚合方式</span><select value={builderAgg} onChange={(e) => setBuilderAgg(e.target.value as Aggregation)}><option value="sum">求和</option><option value="avg">平均值</option><option value="count">计数</option><option value="none">不聚合</option></select></label>
                      <label className="pp-check-field da-builder__check"><input type="checkbox" checked={builderHistogram} onChange={(e) => setBuilderHistogram(e.target.checked)} /><span><strong>数值分布直方图</strong><small>仅柱状图，且不需要 Y 指标</small></span></label>
                    </div>
                    <div className="da-builder__foot"><span className="pp-hint">{builderType === 'scatter' ? '散点图会取两个数值字段绘制相关性。' : '数据会基于当前完整数据集实时聚合。'}</span><button type="button" className="pp-button is-primary" onClick={buildCustomChart}>生成并加入看板</button></div>
                  </section>
                )}

                {chartViews.length === 0 ? <div className="da-empty-charts"><p>暂无图表，点击“自定义图表”添加一个。</p></div> : (
                  <div className="da-chart-grid">
                    {chartViews.map(({ spec, data }) => (
                      <ChartCard key={spec.id} spec={spec} data={data} dark={dark} accent={accent} onRemove={() => setCharts((items) => items.filter((item) => item.id !== spec.id))} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'table' && (
              <div className="da-table-view">
                <section className="da-table-toolbar">
                  <label className="da-search"><span>⌕</span><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="搜索任意单元格内容…" /></label>
                  <div className="da-filter-group">
                    <select value={filterColumn} onChange={(e) => setFilterColumn(e.target.value)}>{dataset.columns.map((c) => <option key={c} value={c}>{c}</option>)}</select>
                    <select value={filterOperator} onChange={(e) => setFilterOperator(e.target.value as DataFilter['operator'])}>{FILTER_OPERATORS.map((op) => <option key={op.value} value={op.value}>{op.label}</option>)}</select>
                    <input value={filterValue} onChange={(e) => setFilterValue(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') applyFilter(); }} placeholder="筛选值" />
                    <button type="button" className="pp-button is-small" onClick={applyFilter}>添加筛选</button>
                  </div>
                  <button type="button" className="pp-button is-small is-ghost" onClick={() => { downloadText(exportRowsAsCsv(dataset.columns, sortedRows), `${dataset.fileName.replace(/\.[^.]+$/, '')}_筛选结果.csv`); }}>↓ 导出筛选结果 CSV</button>
                </section>
                {(filters.length > 0 || search) && (
                  <div className="da-active-filters">
                    <span>当前条件：</span>
                    {search && <button type="button" onClick={() => setSearch('')}>搜索：{search} ×</button>}
                    {filters.map((f, index) => <button key={`${f.column}-${index}`} type="button" onClick={() => setFilters((items) => items.filter((_, i) => i !== index))}>{f.column} {FILTER_OPERATORS.find((op) => op.value === f.operator)?.label} {f.value} ×</button>)}
                    <button type="button" className="is-clear" onClick={() => { setSearch(''); setFilters([]); setPage(1); }}>清空全部</button>
                  </div>
                )}
                <div className="da-table-wrap">
                  <table className="da-table">
                    <thead><tr><th className="da-row-num">#</th>{dataset.columns.map((column) => { const profile = analysis.profiles.find((p) => p.name === column); return <th key={column} onClick={() => sortBy(column)}><span>{column}</span><small>{TYPE_LABELS[profile?.type || 'text']}{sortCol === column ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}</small></th>; })}</tr></thead>
                    <tbody>
                      {pageRows.map((row, rowIndex) => (
                        <tr key={`${safePage}-${rowIndex}`}>
                          <td className="da-row-num">{(safePage - 1) * pageSize + rowIndex + 1}</td>
                          {dataset.columns.map((column) => {
                            const value = row[column];
                            const profile = analysis.profiles.find((p) => p.name === column);
                            return <td key={column} className={value === null || value === '' ? 'is-missing' : profile?.type === 'number' ? 'is-number' : ''}>{value === null || value === '' ? '缺失' : String(value)}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {pageRows.length === 0 && <div className="da-empty-table">没有符合当前筛选条件的数据</div>}
                </div>
                <footer className="da-pagination">
                  <span>共 {sortedRows.length.toLocaleString()} 行 · 第 {safePage} / {pageCount} 页</span>
                  <div><button type="button" className="pp-button is-small" disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)}>上一页</button><button type="button" className="pp-button is-small" disabled={safePage >= pageCount} onClick={() => setPage((p) => p + 1)}>下一页</button></div>
                </footer>
              </div>
            )}

            {activeTab === 'profile' && (
              <div className="da-profile-grid">
                {analysis.profiles.map((profile) => (
                  <article key={profile.name} className="da-profile-card">
                    <header><div><h3>{profile.name}</h3><span className={`da-type-badge is-${profile.type}`}>{TYPE_LABELS[profile.type]}</span></div><span className="da-profile-missing">{profile.missing ? `缺失 ${profile.missing}` : '无缺失'}</span></header>
                    <div className="da-profile-stats">
                      <div><span>唯一值</span><strong>{profile.unique.toLocaleString()}</strong></div>
                      {profile.type === 'number' && <><div><span>平均值</span><strong>{formatNumber(profile.mean || 0)}</strong></div><div><span>中位数</span><strong>{formatNumber(profile.median || 0)}</strong></div><div><span>标准差</span><strong>{formatNumber(profile.stdDev || 0)}</strong></div></>}
                      {profile.type === 'date' && <><div><span>最早</span><strong>{profile.dateMin}</strong></div><div><span>最晚</span><strong>{profile.dateMax}</strong></div></>}
                    </div>
                    {profile.type === 'number' && <div className="da-range-bar"><span>最小 {formatNumber(profile.min || 0, true)}</span><div><i style={{ left: '0%', right: '0%' }} /></div><span>最大 {formatNumber(profile.max || 0, true)}</span></div>}
                    {profile.topValues.length > 0 && (
                      <div className="da-top-values">
                        <span>高频值</span>
                        {profile.topValues.slice(0, 5).map((item) => (
                          <div key={item.value}><b>{item.value}</b><i><em style={{ width: `${(item.count / Math.max(1, profile.topValues[0].count)) * 100}%` }} /></i><small>{item.count}</small></div>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}

            {activeTab === 'ai' && (
              <div className="da-ai-view">
                <section className="da-ai-compose">
                  <div><span className="pp-eyebrow">OPTIONAL AI ANALYSIS</span><h2>让 AI 结合数据画像做深度分析</h2><p>浏览器只发送字段画像、汇总指标、已有本地发现和最多 30 行样例；不会上传完整文件。AI 不会看到未选中的其余原始行。</p></div>
                  <AiEntitlementHint
                    className="pp-membership-card da-ai-entitlement"
                    feature="数据分析 AI"
                    featureKey="dataAnalysisAiRequired"
                    note="本地统计与 ECharts 图表始终可用，不依赖会员额度。"
                  />
                  <label className="pp-field"><span>你希望 AI 重点关注什么？<small>可选</small></span><textarea rows={3} value={focusQuestion} onChange={(e) => setFocusQuestion(e.target.value)} maxLength={500} placeholder="例如：分析销售额上涨的主要原因，找出区域差异，并给出下季度行动建议" /></label>
                  <div className="da-ai-compose__foot"><span className="pp-hint">AI 服务未配置或不可用时，本地洞察与全部图表仍可正常使用。</span><button type="button" className="pp-button is-primary" disabled={aiLoading} onClick={() => void runAi()}>{aiLoading ? 'AI 正在分析数据…' : aiResult ? '重新进行 AI 分析' : '开始 AI 深度分析'}</button></div>
                </section>
                {aiError && <div className="pp-alert is-danger">{aiError}</div>}
                {aiLoading && <div className="da-ai-loading"><span /><strong>AI 正在读取统计摘要与样例数据…</strong><p>正在提炼关键发现、风险、行动建议与图表方案</p></div>}
                {aiResult && !aiLoading && (
                  <section className="da-ai-result">
                    <header className="da-ai-result__hero"><div><span className="pp-eyebrow">AI EXECUTIVE SUMMARY</span><h2>{aiResult.headline}</h2><p>{aiResult.overview}</p></div>{aiResult.usage && <span className="pp-mono">{aiResult.usage.model} · {aiResult.usage.promptTokens + aiResult.usage.completionTokens} tokens</span>}</header>
                    <div className="da-ai-columns">
                      <div>
                        <h3>关键发现</h3>
                        <div className="da-ai-list">{aiResult.keyFindings.map((item, i) => <article key={`${item.title}-${i}`}><b>{String(i + 1).padStart(2, '0')}</b><div><h4>{item.title}</h4><p>{item.detail}</p>{item.evidence && <small>证据：{item.evidence}</small>}</div></article>)}</div>
                      </div>
                      <div>
                        <h3>风险与异常</h3>
                        <div className="da-ai-risk-list">{aiResult.risks.length ? aiResult.risks.map((item, i) => <article key={`${item.title}-${i}`} className={`is-${item.severity}`}><span>{item.severity}</span><div><h4>{item.title}</h4><p>{item.detail}</p></div></article>) : <p className="pp-hint">AI 未发现需要特别提示的风险。</p>}</div>
                      </div>
                    </div>
                    <div className="da-ai-recommendations">
                      <h3>行动建议</h3>
                      <div>{aiResult.recommendations.map((item, i) => <article key={`${item.title}-${i}`}><span>{item.priority}优先</span><div><h4>{item.title}</h4><p>{item.detail}</p></div></article>)}</div>
                    </div>
                    {aiResult.chartIdeas.length > 0 && (
                      <div className="da-ai-chart-ideas">
                        <h3>AI 建议的图表</h3>
                        <div>{aiResult.chartIdeas.map((idea, i) => <article key={`${idea.title}-${i}`}><div><span className="pp-eyebrow">{idea.type.toUpperCase()} · {idea.aggregation.toUpperCase()}</span><h4>{idea.title}</h4><p>{idea.x}{idea.y ? ` × ${idea.y}` : ''} · {idea.reason}</p></div><button type="button" className="pp-button is-small" onClick={() => addAiChart(idea)}>加入看板</button></article>)}</div>
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};

export default DataAnalysisPage;
