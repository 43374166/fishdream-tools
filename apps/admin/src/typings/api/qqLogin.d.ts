declare namespace Api {
  namespace QQLogin {
    interface Settings {
      enabled: boolean;
      configured: boolean;
      ready: boolean;
      appId: string;
      appKeyConfigured: boolean;
      redirectUri: string;
      frontendBaseUrl: string;
      scope: string;
      updatedAt: string;
      updatedBy: string;
    }

    interface UpdateSettings {
      enabled: boolean;
      appId: string;
      appKey?: string;
      clearAppKey: boolean;
      redirectUri: string;
      frontendBaseUrl: string;
      scope: string;
    }
  }
}
