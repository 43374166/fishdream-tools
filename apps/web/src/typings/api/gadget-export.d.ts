declare namespace Api {
  namespace GadgetExport {
    type Mode = 'single' | 'nine' | 'cutout';

    interface Watermark {
      enabled: boolean;
      text: string;
      opacity: number;
    }

    interface AuthorizeRequest {
      mode: Mode;
      targetWidth: number;
      targetHeight: number;
      gridCount: number;
      wantOriginalQuality: boolean;
    }

    interface AuthorizeResponse {
      allowed: boolean;
      token?: string;
      expiresAt?: number;
      maxLongEdge: number;
      watermark: Watermark;
      allowZip: boolean;
      quotaRemaining: number;
      code?: string;
      message?: string;
      upgradeRequired?: boolean;
    }

    interface ConfirmRequest {
      token: string;
    }

    interface ConfirmResponse {
      confirmed: boolean;
      quotaRemaining: number;
      exportedAt: string;
    }

    interface MemberInfo {
      isPro: boolean;
      planName: string;
      status: string;
      dailyQuota: number;
      usedToday: number;
      quotaRemaining: number;
    }

    interface ExportPolicyInfo {
      dailyQuota: number;
      maxLongEdge: number;
      watermark: Watermark;
      allowZip: boolean;
    }

    interface MeResponse {
      member: MemberInfo;
      maxLongEdge: number;
      watermark: Watermark;
      allowZip: boolean;
      freePolicy: ExportPolicyInfo;
      memberPolicy: ExportPolicyInfo;
    }
  }
}
