declare namespace Api {
  namespace AI {
    type TaskType = 'contract_review' | 'ocr_process';
    type RiskLevel = 'high' | 'medium' | 'low';

    interface TaskItem {
      id: number;
      taskType: TaskType;
      title: string;
      status: 'processing' | 'success' | 'failed';
      fileName: string;
      overallRisk: RiskLevel | '';
      riskScore: number;
      model: string;
      reportMarkdown: string;
      promptTokens: number;
      completionTokens: number;
      errorMessage: string;
      createdAt: string;
      updatedAt: string;
    }

    interface AnalysisIssue {
      id: string;
      severity: RiskLevel;
      category: string;
      clauseTitle: string;
      page: number;
      location: string;
      original: string;
      problem: string;
      risk: string;
      suggestion: string;
      suggestedClause: string;
      legalBasis: string;
    }

    interface ChecklistItem {
      label: string;
      status: 'present' | 'missing' | 'unclear' | string;
      note: string;
    }

    interface ContractAnalysis {
      summary: string;
      overallRisk: RiskLevel;
      score: number;
      parties: string[];
      issues: AnalysisIssue[];
      checklist: ChecklistItem[];
      disclaimer: string;
    }

    interface ContractAnalyzeRequest {
      fileId: number;
      contractType?: string;
      focusAreas?: string[];
      language?: string;
    }

    interface ContractTextAnalyzeRequest {
      fileId?: number;
      title?: string;
      text: string;
      contractType?: string;
      focusAreas?: string[];
      language?: string;
    }

    interface ContractAnalyzeResponse {
      task: TaskItem;
      analysis: ContractAnalysis;
      extractedText: string;
      inputTruncated: boolean;
      cached?: boolean;
      reportLocked?: boolean;
    }

    interface OCRCorrection {
      original: string;
      suggested: string;
      reason: string;
      confidence: string;
    }

    interface OCRResult {
      summary: string;
      resultMarkdown: string;
      keyPoints: string[];
      corrections: OCRCorrection[];
      structuredData: Record<string, unknown>;
      disclaimer: string;
    }

    interface OCRImage {
      fileId?: number;
      fileName: string;
      url?: string;
    }

    interface OCRProcessRequest {
      title?: string;
      text: string;
      action?: string;
      images?: OCRImage[];
    }

    interface OCRProcessResponse {
      task: TaskItem;
      result: OCRResult;
      sourceText: string;
    }

    interface Overview {
      provider: string;
      model: string;
      providerReady: boolean;
      totalTasks: number;
      contractTasks: number;
      ocrTasks: number;
      highRiskTasks: number;
      promptTokens: number;
      outputTokens: number;
      recentTasks: TaskItem[];
    }

    interface TaskDetail {
      task: TaskItem & {
        userId: number;
        fileId: number;
        sourceText?: string;
      };
      contractResult?: ContractAnalysis;
      ocrResult?: OCRResult;
      sourceText: string;
      reportLocked?: boolean;
    }
  }
}

