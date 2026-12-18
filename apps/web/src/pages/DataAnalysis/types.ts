export type CellValue = string | number | boolean | null;

export interface Dataset {
  fileName: string;
  sheetName?: string;
  columns: string[];
  rows: Record<string, CellValue>[];
  truncated?: boolean;
}

export type ColumnType = 'number' | 'date' | 'category' | 'text' | 'boolean';

export interface ValueCount {
  value: string;
  count: number;
}

export interface ColumnProfile {
  name: string;
  type: ColumnType;
  missing: number;
  unique: number;
  min?: number;
  max?: number;
  mean?: number;
  median?: number;
  sum?: number;
  stdDev?: number;
  dateMin?: string;
  dateMax?: string;
  topValues: ValueCount[];
}

export interface NumericSummary {
  column: string;
  sum: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  stdDev: number;
}

export interface DatasetMetrics {
  rows: number;
  columns: number;
  numericColumns: number;
  categoryColumns: number;
  dateColumns: number;
  booleanColumns: number;
  missingCells: number;
  missingRate: number;
  duplicateRows: number;
  numeric: NumericSummary[];
}

export interface Finding {
  id: string;
  title: string;
  detail: string;
  type: 'insight' | 'positive' | 'warning' | 'neutral';
  evidence?: string;
}

export type ChartType = 'line' | 'bar' | 'pie' | 'scatter';
export type Aggregation = 'sum' | 'avg' | 'count' | 'none';

export interface ChartSpec {
  id: string;
  title: string;
  type: ChartType;
  x: string;
  y: string;
  aggregation: Aggregation;
  reason?: string;
  histogram?: boolean;
}

export interface ChartData {
  categories: string[];
  series: Array<{ name: string; values: Array<number | null> }>;
  scatter?: Array<{ name: string; value: [number, number] }>;
}

export interface AnalysisResult {
  metrics: DatasetMetrics;
  profiles: ColumnProfile[];
  findings: Finding[];
  suggestions: ChartSpec[];
}

export interface DataFilter {
  column: string;
  operator: 'contains' | 'equals' | 'gt' | 'gte' | 'lt' | 'lte';
  value: string;
}

export interface AiInsightItem {
  title: string;
  detail: string;
  evidence: string;
}

export interface AiRiskItem {
  title: string;
  detail: string;
  severity: '高' | '中' | '低';
}

export interface AiRecommendationItem {
  title: string;
  detail: string;
  priority: '高' | '中' | '低';
}

export interface AiChartIdea {
  title: string;
  type: ChartType;
  x: string;
  y: string;
  aggregation: Aggregation;
  reason: string;
}

export interface AiAnalysisResult {
  headline: string;
  overview: string;
  keyFindings: AiInsightItem[];
  risks: AiRiskItem[];
  recommendations: AiRecommendationItem[];
  chartIdeas: AiChartIdea[];
  usage?: {
    promptTokens: number;
    completionTokens: number;
    model: string;
  };
}
