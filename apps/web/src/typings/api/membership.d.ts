declare namespace Api {
  namespace Membership {
    interface Features {
      freeMonthlyAuditQuota: number;
      memberMonthlyAuditQuota: number;
      historyFreeRetentionDays: number;
      historyMemberRetentionDays: number;
      imageAuditRequired: boolean;
      fullReportRequired: boolean;
      planFreeMonthlyAiQuota: number;
      planMemberMonthlyAiQuota: number;
      planFreeProjectLimit: number;
      planMemberProjectLimit: number;
      videoPlanFreeMonthlyAiQuota: number;
      videoPlanMemberMonthlyAiQuota: number;
      videoPlanFreeProjectLimit: number;
      videoPlanMemberProjectLimit: number;
      gadgetFreeDailyQuota: number;
      gadgetMemberDailyQuota: number;
      gadgetFreeMaxLongEdge: number;
      gadgetMemberMaxLongEdge: number;
      gadgetFreeAllowZip: boolean;
      gadgetMemberAllowZip: boolean;
      gadgetFreeWatermarkEnabled: boolean;
      gadgetMemberWatermarkEnabled: boolean;
      gadgetWatermarkText: string;
      gadgetWatermarkOpacity: number;
      contractDraftRequired: boolean;
      dataAnalysisAiRequired: boolean;
      wechatArticleAiRequired: boolean;
      pptAiRequired: boolean;
      markdownAiRequired: boolean;
      registerVipDays: number;
    }

    interface PublicInfo {
      registerVipDays: number;
    }

    interface Status {
      active: boolean;
      superadmin: boolean;
      planName: string;
      expiresAt: string;
      permanent: boolean;
      status: string;
      features: Features;
      monthlyQuota: number;
      monthlyUsed: number;
      remainingAudits: number;
      historyRetentionDays: number;
    }
  }
}
