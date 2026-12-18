import type {
  AnalysisResult,
  CellValue,
  ChartData,
  ChartSpec,
  ColumnProfile,
  ColumnType,
  DataFilter,
  Dataset,
  DatasetMetrics,
  Finding,
  NumericSummary,
  ValueCount,
} from './types';

export function toNumber(value: CellValue | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  let text = value.trim().replace(/[￥¥$€£,\s]/g, '');
  if (!text) return NaN;
  const percent = text.endsWith('%');
  if (percent) text = text.slice(0, -1);
  if (!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(text)) return NaN;
  const n = Number(text);
  return percent ? n / 100 : n;
}

export function toTimestamp(value: CellValue | undefined): number {
  if (typeof value !== 'string') return NaN;
  const text = value.trim();
  if (!/^\d{4}[-/年]\d{1,2}(?:[-/月]\d{1,2}日?)?/.test(text)) return NaN;
  const normalized = text.replace(/年|月/g, '-').replace(/日/g, '').replace(/\//g, '-').replace(' ', 'T');
  const time = Date.parse(normalized);
  return Number.isFinite(time) ? time : NaN;
}

function isBlank(value: CellValue | undefined): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

function keyOf(value: CellValue | undefined): string {
  if (isBlank(value)) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

function inferColumnType(values: CellValue[]): ColumnType {
  const nonEmpty = values.filter((v) => !isBlank(v));
  if (!nonEmpty.length) return 'text';
  const numeric = nonEmpty.filter((v) => Number.isFinite(toNumber(v))).length;
  const dates = nonEmpty.filter((v) => Number.isFinite(toTimestamp(v))).length;
  const bools = nonEmpty.filter((v) => typeof v === 'boolean' || /^(true|false|是|否)$/i.test(String(v))).length;
  const unique = new Set(nonEmpty.map(keyOf)).size;
  if (numeric / nonEmpty.length >= 0.75) return 'number';
  if (dates / nonEmpty.length >= 0.75) return 'date';
  if (bools / nonEmpty.length >= 0.9) return 'boolean';
  if (unique <= Math.max(30, nonEmpty.length * 0.25) || unique / nonEmpty.length <= 0.4) return 'category';
  return 'text';
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined
    ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
    : sorted[base];
}

function numericStats(values: number[]): Omit<NumericSummary, 'column'> {
  const count = values.length;
  const sum = values.reduce((total, value) => total + value, 0);
  const mean = count ? sum / count : 0;
  const sorted = [...values].sort((a, b) => a - b);
  const median = quantile(sorted, 0.5);
  const variance = count > 1
    ? values.reduce((total, value) => total + (value - mean) ** 2, 0) / count
    : 0;
  return {
    sum,
    mean,
    median,
    min: sorted[0] ?? 0,
    max: sorted[count - 1] ?? 0,
    stdDev: Math.sqrt(variance),
  };
}

function topCounts(values: CellValue[], limit = 10): ValueCount[] {
  const counts = new Map<string, number>();
  values.forEach((value) => {
    if (isBlank(value)) return;
    const key = keyOf(value);
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return Array.from(counts.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'zh-CN'))
    .slice(0, limit);
}

export function formatNumber(value: number, compact = false): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (compact && abs >= 100_000_000) return `${(value / 100_000_000).toFixed(2)}亿`;
  if (compact && abs >= 10_000) return `${(value / 10_000).toFixed(2)}万`;
  if (Number.isInteger(value)) return value.toLocaleString('zh-CN');
  if (abs > 0 && abs < 0.01) return `${(value * 100).toFixed(2)}%`;
  return value.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
}

function pearson(rows: Record<string, CellValue>[], x: string, y: string): number | null {
  const pairs: Array<[number, number]> = [];
  for (const row of rows.slice(0, 5000)) {
    const xv = toNumber(row[x]);
    const yv = toNumber(row[y]);
    if (Number.isFinite(xv) && Number.isFinite(yv)) pairs.push([xv, yv]);
  }
  if (pairs.length < 5) return null;
  const mx = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
  const my = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
  let numerator = 0;
  let dx = 0;
  let dy = 0;
  pairs.forEach(([x1, y1]) => {
    numerator += (x1 - mx) * (y1 - my);
    dx += (x1 - mx) ** 2;
    dy += (y1 - my) ** 2;
  });
  if (dx === 0 || dy === 0) return null;
  return numerator / Math.sqrt(dx * dy);
}

function formatDateKey(timestamp: number, useMonth: boolean): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return useMonth
    ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
    : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function analyzeDataset(dataset: Dataset): AnalysisResult {
  const { rows, columns } = dataset;
  const profiles: ColumnProfile[] = columns.map((name) => {
    const values = rows.map((row) => row[name]);
    const nonEmpty = values.filter((v) => !isBlank(v));
    const type = inferColumnType(values);
    const uniqueValues = new Set(nonEmpty.map(keyOf));
    const profile: ColumnProfile = {
      name,
      type,
      missing: values.length - nonEmpty.length,
      unique: uniqueValues.size,
      topValues: type === 'number' || type === 'date' ? [] : topCounts(values, 8),
    };
    if (type === 'number') {
      const nums = nonEmpty.map(toNumber).filter(Number.isFinite);
      if (nums.length) Object.assign(profile, numericStats(nums));
    } else if (type === 'date') {
      const times = nonEmpty.map(toTimestamp).filter(Number.isFinite).sort((a, b) => a - b);
      if (times.length) {
        profile.dateMin = formatDateKey(times[0], false);
        profile.dateMax = formatDateKey(times[times.length - 1], false);
        profile.min = times[0];
        profile.max = times[times.length - 1];
      }
    }
    return profile;
  });

  const numericProfiles = profiles.filter((p) => p.type === 'number');
  const categoryProfiles = profiles.filter((p) => p.type === 'category');
  const dateProfiles = profiles.filter((p) => p.type === 'date');
  const numericSummaries: NumericSummary[] = numericProfiles.map((p) => ({
    column: p.name,
    sum: p.sum || 0,
    mean: p.mean || 0,
    median: p.median || 0,
    min: p.min || 0,
    max: p.max || 0,
    stdDev: p.stdDev || 0,
  }));
  const missingCells = profiles.reduce((sum, p) => sum + p.missing, 0);
  const totalCells = Math.max(1, rows.length * columns.length);
  const rowKeys = new Set(rows.map((row) => columns.map((col) => keyOf(row[col])).join('\u001f')));
  const metrics: DatasetMetrics = {
    rows: rows.length,
    columns: columns.length,
    numericColumns: numericProfiles.length,
    categoryColumns: categoryProfiles.length,
    dateColumns: dateProfiles.length,
    booleanColumns: profiles.filter((p) => p.type === 'boolean').length,
    missingCells,
    missingRate: missingCells / totalCells,
    duplicateRows: Math.max(0, rows.length - rowKeys.size),
    numeric: numericSummaries,
  };

  const findings: Finding[] = [];
  const primaryNumeric = numericProfiles[0];
  if (primaryNumeric) {
    findings.push({
      id: 'numeric_overview',
      title: `${primaryNumeric.name} 的总体表现`,
      detail: `合计 ${formatNumber(primaryNumeric.sum || 0, true)}，平均 ${formatNumber(primaryNumeric.mean || 0)}，中位数 ${formatNumber(primaryNumeric.median || 0)}，最大值 ${formatNumber(primaryNumeric.max || 0)}。`,
      type: 'insight',
      evidence: `范围 ${formatNumber(primaryNumeric.min || 0)} – ${formatNumber(primaryNumeric.max || 0)}，标准差 ${formatNumber(primaryNumeric.stdDev || 0)}`,
    });
  }

  let bestShare: {
    category: string;
    column: string;
    measure: string;
    value: number;
    share: number;
  } | null = null;
  if (categoryProfiles.length && numericProfiles.length) {
    for (const category of categoryProfiles.slice(0, 3)) {
      for (const measure of numericProfiles.slice(0, 3)) {
        const groups = new Map<string, number>();
        rows.forEach((row) => {
          const key = keyOf(row[category.name]);
          const val = toNumber(row[measure.name]);
          if (key && Number.isFinite(val)) groups.set(key, (groups.get(key) || 0) + val);
        });
        const total = Array.from(groups.values()).reduce((s, v) => s + Math.abs(v), 0);
        if (!total) continue;
        const [topKey, topValue] = Array.from(groups.entries()).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
        const share = Math.abs(topValue) / total;
        if (!bestShare || share > bestShare.share) {
          bestShare = {
            category: topKey,
            column: category.name,
            measure: measure.name,
            value: topValue,
            share,
          };
        }
      }
    }
    if (bestShare) {
      findings.push({
        id: 'top_contribution',
        title: `「${bestShare.category}」贡献最突出`,
        detail: `在 ${bestShare.measure} 中，「${bestShare.category}」为 ${formatNumber(bestShare.value, true)}，约占各分组绝对值总量的 ${(bestShare.share * 100).toFixed(1)}%。`,
        type: bestShare.share >= 0.4 ? 'warning' : 'positive',
        evidence: `按 ${bestShare.measure} 汇总并按 ${bestShare.column} 分组`,
      });
    }
  }

  if (dateProfiles.length && numericProfiles.length) {
    const dateCol = dateProfiles[0].name;
    const measure = numericProfiles[0].name;
    const times = rows.map((row) => toTimestamp(row[dateCol])).filter(Number.isFinite).sort((a, b) => a - b);
    const useMonth = times.length > 1 && times[times.length - 1] - times[0] > 400 * 86400_000;
    const groups = new Map<string, { sum: number; count: number }>();
    rows.forEach((row) => {
      const time = toTimestamp(row[dateCol]);
      const val = toNumber(row[measure]);
      if (!Number.isFinite(time) || !Number.isFinite(val)) return;
      const key = formatDateKey(time, useMonth);
      const cur = groups.get(key) || { sum: 0, count: 0 };
      cur.sum += val;
      cur.count++;
      groups.set(key, cur);
    });
    const ordered = Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
    if (ordered.length >= 2) {
      const first = ordered[0][1].sum;
      const last = ordered[ordered.length - 1][1].sum;
      const change = first !== 0 ? (last - first) / Math.abs(first) : null;
      findings.push({
        id: 'time_trend',
        title: `${measure} 呈${last >= first ? '上升' : '下降'}趋势`,
        detail: `首期 ${formatNumber(first, true)}，末期 ${formatNumber(last, true)}${change !== null ? `，变化 ${(change * 100).toFixed(1)}%` : ''}。`,
        type: last >= first ? 'positive' : 'warning',
        evidence: `按 ${dateCol} 的 ${useMonth ? '月份' : '日期'} 汇总`,
      });
    }
  }

  let bestCorrelation: { pair: [string, string]; value: number } | null = null;
  for (let i = 0; i < numericProfiles.length; i++) {
    for (let j = i + 1; j < numericProfiles.length; j++) {
      const value = pearson(rows, numericProfiles[i].name, numericProfiles[j].name);
      if (value !== null && (!bestCorrelation || Math.abs(value) > Math.abs(bestCorrelation.value))) {
        bestCorrelation = { pair: [numericProfiles[i].name, numericProfiles[j].name], value };
      }
    }
  }
  if (bestCorrelation && Math.abs(bestCorrelation.value) >= 0.35) {
    findings.push({
      id: 'correlation',
      title: `${bestCorrelation.pair[0]} 与 ${bestCorrelation.pair[1]} 存在${bestCorrelation.value >= 0 ? '正' : '负'}相关`,
      detail: `相关系数约 ${bestCorrelation.value.toFixed(2)}。${Math.abs(bestCorrelation.value) >= 0.7 ? '关联较强' : '存在一定关联'}，但相关性不代表因果关系。`,
      type: 'insight',
      evidence: `基于 ${Math.min(rows.length, 5000).toLocaleString()} 行有效数值对的 Pearson 相关系数`,
    });
  }

  let outlierCount = 0;
  let outlierColumn = '';
  numericProfiles.forEach((profile) => {
    const nums = rows.map((row) => toNumber(row[profile.name])).filter(Number.isFinite).sort((a, b) => a - b);
    if (nums.length < 8) return;
    const q1 = quantile(nums, 0.25);
    const q3 = quantile(nums, 0.75);
    const iqr = q3 - q1;
    if (iqr <= 0) return;
    const count = nums.filter((v) => v < q1 - 1.5 * iqr || v > q3 + 1.5 * iqr).length;
    if (count > outlierCount) {
      outlierCount = count;
      outlierColumn = profile.name;
    }
  });
  if (outlierCount > 0) {
    findings.push({
      id: 'outliers',
      title: `发现 ${outlierCount} 个潜在异常值`,
      detail: `主要集中在「${outlierColumn}」，超出四分位距 1.5 倍范围，建议回到原始记录确认是业务尖峰还是录入错误。`,
      type: 'warning',
      evidence: `按 ${outlierColumn} 的 IQR 规则检测`,
    });
  }
  if (missingCells > 0 || metrics.duplicateRows > 0) {
    findings.push({
      id: 'quality',
      title: '数据质量需要关注',
      detail: `共有 ${missingCells.toLocaleString()} 个缺失单元格（${(metrics.missingRate * 100).toFixed(2)}%），${metrics.duplicateRows.toLocaleString()} 行完全重复。`,
      type: metrics.missingRate > 0.1 || metrics.duplicateRows > rows.length * 0.05 ? 'warning' : 'neutral',
      evidence: `${rows.length.toLocaleString()} 行 × ${columns.length} 列`,
    });
  }
  if (!findings.length) {
    findings.push({
      id: 'basic',
      title: '已完成基础画像',
      detail: `共读取 ${rows.length.toLocaleString()} 行 ${columns.length} 列数据，可继续添加图表或使用 AI 分析。`,
      type: 'neutral',
    });
  }

  const suggestions: ChartSpec[] = [];
  const add = (spec: Omit<ChartSpec, 'id'>) => {
    if (suggestions.length < 6) suggestions.push({ ...spec, id: `auto_${suggestions.length + 1}` });
  };
  if (dateProfiles.length && numericProfiles.length) {
    add({ title: `${numericProfiles[0].name} 时间趋势`, type: 'line', x: dateProfiles[0].name, y: numericProfiles[0].name, aggregation: 'sum', reason: '按时间观察指标变化趋势' });
  }
  if (categoryProfiles.length && numericProfiles.length) {
    add({ title: `按 ${categoryProfiles[0].name} 对比 ${numericProfiles[0].name}`, type: 'bar', x: categoryProfiles[0].name, y: numericProfiles[0].name, aggregation: 'sum', reason: '比较不同类别的指标高低' });
    const top = topCounts(rows.map((row) => row[categoryProfiles[0].name]), 9);
    const numericMin = numericProfiles[0].min ?? 0;
    if (top.length <= 8 && numericMin >= 0) {
      add({ title: `${numericProfiles[0].name} 构成占比`, type: 'pie', x: categoryProfiles[0].name, y: numericProfiles[0].name, aggregation: 'sum', reason: '展示主要类别对总量的贡献占比' });
    }
  }
  if (numericProfiles.length >= 2) {
    add({ title: `${numericProfiles[0].name} vs ${numericProfiles[1].name}`, type: 'scatter', x: numericProfiles[0].name, y: numericProfiles[1].name, aggregation: 'none', reason: '观察两个数值指标之间的关系与离群点' });
  }
  if (!suggestions.length && numericProfiles.length) {
    add({ title: `${numericProfiles[0].name} 分布`, type: 'bar', x: numericProfiles[0].name, y: numericProfiles[0].name, aggregation: 'count', histogram: true, reason: '用直方图查看数值分布' });
  }
  if (!suggestions.length && categoryProfiles.length) {
    add({ title: `${categoryProfiles[0].name} 频次分布`, type: 'bar', x: categoryProfiles[0].name, y: '', aggregation: 'count', reason: '统计不同类别的出现次数' });
  }
  return { metrics, profiles, findings, suggestions };
}

function dateKeyForSpec(rows: Record<string, CellValue>[], dateCol: string): { useMonth: boolean } {
  const times = rows.map((row) => toTimestamp(row[dateCol])).filter(Number.isFinite).sort((a, b) => a - b);
  return { useMonth: times.length > 1 && times[times.length - 1] - times[0] > 400 * 86400_000 };
}

export function buildChartData(dataset: Dataset, spec: ChartSpec): ChartData {
  const { rows } = dataset;
  if (spec.type === 'scatter') {
    const points = rows
      .map((row, index) => {
        const x = toNumber(row[spec.x]);
        const y = toNumber(row[spec.y]);
        return Number.isFinite(x) && Number.isFinite(y) ? { name: `#${index + 1}`, value: [x, y] as [number, number] } : null;
      })
      .filter(Boolean)
      .slice(0, 1200) as Array<{ name: string; value: [number, number] }>;
    return { categories: [], series: [{ name: `${spec.x} vs ${spec.y}`, values: [] }], scatter: points };
  }

  if (spec.histogram) {
    const values = rows.map((row) => toNumber(row[spec.x])).filter(Number.isFinite);
    if (!values.length) return { categories: [], series: [{ name: '频次', values: [] }] };
    const min = Math.min(...values);
    const max = Math.max(...values);
    const bins = Math.min(12, Math.max(5, Math.ceil(Math.sqrt(values.length))));
    const width = max === min ? 1 : (max - min) / bins;
    const counts = Array(bins).fill(0);
    values.forEach((value) => {
      const index = Math.min(bins - 1, Math.floor((value - min) / width));
      counts[index]++;
    });
    return {
      categories: counts.map((_, i) => `${formatNumber(min + i * width)}–${formatNumber(min + (i + 1) * width)}`),
      series: [{ name: '频次', values: counts }],
    };
  }

  const profile = inferColumnType(rows.map((row) => row[spec.x]));
  const isDate = profile === 'date';
  const useMonth = isDate ? dateKeyForSpec(rows, spec.x).useMonth : false;
  const groups = new Map<string, { sum: number; count: number; first: number | null }>();
  rows.forEach((row) => {
    const rawKey = row[spec.x];
    if (isBlank(rawKey)) return;
    let key = keyOf(rawKey);
    if (isDate) {
      const time = toTimestamp(rawKey);
      if (!Number.isFinite(time)) return;
      key = formatDateKey(time, useMonth);
    }
    const yVal = spec.y ? toNumber(row[spec.y]) : NaN;
    if (spec.aggregation !== 'count' && !Number.isFinite(yVal)) return;
    const cur = groups.get(key) || { sum: 0, count: 0, first: null };
    if (Number.isFinite(yVal)) {
      cur.sum += yVal;
      cur.count++;
      if (cur.first === null) cur.first = yVal;
    } else if (spec.aggregation === 'count') {
      cur.count++;
    }
    groups.set(key, cur);
  });
  let pairs = Array.from(groups.entries()).map(([key, value]) => ({
    key,
    value:
      spec.aggregation === 'count'
        ? value.count
        : spec.aggregation === 'avg'
          ? value.sum / Math.max(1, value.count)
          : spec.aggregation === 'none'
            ? value.first ?? 0
            : value.sum,
  }));
  if (isDate) {
    pairs.sort((a, b) => a.key.localeCompare(b.key));
  } else {
    const limit = spec.type === 'pie' ? 10 : 24;
    pairs.sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    if (pairs.length > limit) {
      const rest = pairs.slice(limit - 1);
      pairs = [
        ...pairs.slice(0, limit - 1),
        { key: '其他', value: rest.reduce((sum, item) => sum + item.value, 0) },
      ];
    }
  }
  const seriesName =
    spec.aggregation === 'count'
      ? '记录数'
      : spec.aggregation === 'avg'
        ? `${spec.y} 平均值`
        : spec.aggregation === 'none'
          ? spec.y
          : `${spec.y} 合计`;
  return {
    categories: pairs.map((item) => item.key),
    series: [{ name: seriesName, values: pairs.map((item) => item.value) }],
  };
}

export function applyDataFilters(
  rows: Record<string, CellValue>[],
  filters: DataFilter[],
  search: string
): Record<string, CellValue>[] {
  const keyword = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (keyword && !Object.values(row).some((value) => keyOf(value).toLowerCase().includes(keyword))) {
      return false;
    }
    for (const filter of filters) {
      const raw = row[filter.column];
      const expected = filter.value.trim();
      if (!expected) continue;
      if (filter.operator === 'contains') {
        if (!keyOf(raw).toLowerCase().includes(expected.toLowerCase())) return false;
      } else if (filter.operator === 'equals') {
        const numericMatch = Number.isFinite(toNumber(raw)) && Number.isFinite(Number(expected));
        if (numericMatch ? toNumber(raw) !== Number(expected) : keyOf(raw).toLowerCase() !== expected.toLowerCase()) return false;
      } else {
        const actual = toNumber(raw);
        const target = Number(expected);
        if (!Number.isFinite(actual) || !Number.isFinite(target)) return false;
        if (filter.operator === 'gt' && !(actual > target)) return false;
        if (filter.operator === 'gte' && !(actual >= target)) return false;
        if (filter.operator === 'lt' && !(actual < target)) return false;
        if (filter.operator === 'lte' && !(actual <= target)) return false;
      }
    }
    return true;
  });
}

export function exportRowsAsCsv(columns: string[], rows: Record<string, CellValue>[]): string {
  const escape = (value: CellValue) => {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `\uFEFF${[columns.map(escape).join(','), ...rows.map((row) => columns.map((col) => escape(row[col])).join(','))].join('\r\n')}`;
}
