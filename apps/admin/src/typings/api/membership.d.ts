declare namespace Api {
  namespace Membership {
    interface FeatureSettings {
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
      updatedBy?: string;
      updatedAt?: string;
    }

    interface GrantRequest {
      planName: string;
      days: number;
      permanent: boolean;
      notes: string;
    }

    interface Membership {
      userId: number;
      planName: string;
      status: string;
      expiresAt: string;
      grantedBy: string;
      notes: string;
      createdAt: string;
      updatedAt: string;
    }

    interface AdminUserItem {
      id: number;
      username: string;
      nickname: string;
      email: string;
      accountStatus: number;
      isSuperAdmin: boolean;
      isMember: boolean;
      membershipStatus: string;
      planName: string;
      expiresAt: string;
      permanent: boolean;
      updatedAt: string;
    }
  }
}
