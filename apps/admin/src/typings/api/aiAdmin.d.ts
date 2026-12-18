declare namespace Api {
  namespace AI {
    interface AdminSettings {
      provider: string;
      baseUrl: string;
      model: string;
      apiKeyConfigured: boolean;
      apiKeySource: 'admin' | 'environment' | 'none' | string;
      timeoutSeconds: number;
      maxInputChars: number;
      contractSystemPrompt: string;
      ocrSystemPrompt: string;
      contractDraftPrompt: string;
      markdownImagePrompt: string;
      markdownDocumentPrompt: string;
      photoPlanStageOnePrompt: string;
      photoPlanStageTwoPrompt: string;
      videoPlanStageOnePrompt: string;
      videoPlanStageTwoPrompt: string;
      pptGeneratePrompt: string;
      wechatArticlePrompt: string;
      dataAnalysisPrompt: string;
      defaultContractPrompt: string;
      defaultOCRPrompt: string;
      defaultContractDraftPrompt: string;
      defaultMarkdownImagePrompt: string;
      defaultMarkdownDocumentPrompt: string;
      defaultPhotoPlanStageOnePrompt: string;
      defaultPhotoPlanStageTwoPrompt: string;
      defaultVideoPlanStageOnePrompt: string;
      defaultVideoPlanStageTwoPrompt: string;
      defaultPptGeneratePrompt: string;
      defaultWechatArticlePrompt: string;
      defaultDataAnalysisPrompt: string;
      updatedAt: string;
      updatedBy: string;
    }

    interface UpdateAdminSettings {
      provider: string;
      baseUrl: string;
      model: string;
      apiKey?: string;
      clearApiKey?: boolean;
      timeoutSeconds: number;
      maxInputChars: number;
      contractSystemPrompt: string;
      ocrSystemPrompt: string;
      contractDraftPrompt: string;
      markdownImagePrompt: string;
      markdownDocumentPrompt: string;
      photoPlanStageOnePrompt: string;
      photoPlanStageTwoPrompt: string;
      videoPlanStageOnePrompt: string;
      videoPlanStageTwoPrompt: string;
      pptGeneratePrompt: string;
      wechatArticlePrompt: string;
      dataAnalysisPrompt: string;
    }

    interface TestConnectionResult {
      model: string;
      latencyMs: number;
      promptTokens: number;
      completionTokens: number;
    }
  }
}
