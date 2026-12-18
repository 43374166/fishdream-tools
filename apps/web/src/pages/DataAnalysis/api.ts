import { request } from '@/utils/request';
import type {
  AiAnalysisResult,
  ColumnProfile,
  DatasetMetrics,
} from './types';

export interface AiAnalyzePayload {
  fileName: string;
  focusQuestion: string;
  columns: Array<{
    name: string;
    type: string;
    missing: number;
    unique: number;
    min?: number;
    max?: number;
    mean?: number;
    topValues?: Array<{ value: string; count: number }>;
  }>;
  metrics: DatasetMetrics;
  sampleRows: Array<Record<string, unknown>>;
  localFindings: string[];
}

export const analyzeDataWithAiApi = (data: AiAnalyzePayload) =>
  request<AiAnalysisResult>({
    url: '/api/data-analysis/analyze',
    method: 'post',
    data,
    timeout: 5 * 60 * 1000,
    headers: { repeatSubmit: false },
  });

export function profilesToAiColumns(profiles: ColumnProfile[]) {
  return profiles.map((profile) => ({
    name: profile.name,
    type: profile.type,
    missing: profile.missing,
    unique: profile.unique,
    min: profile.min,
    max: profile.max,
    mean: profile.mean,
    topValues: profile.topValues.slice(0, 6),
  }));
}
