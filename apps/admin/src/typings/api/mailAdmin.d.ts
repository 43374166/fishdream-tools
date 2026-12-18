declare namespace Api {
  namespace MailAdmin {
    interface Settings {
      enabled: boolean;
      configured: boolean;
      host: string;
      port: number;
      security: 'ssl' | 'starttls' | 'none' | string;
      username: string;
      passwordConfigured: boolean;
      passwordSource: 'admin' | 'environment' | 'none' | string;
      from: string;
      fromName: string;
      source: 'admin' | 'environment' | 'none' | string;
      updatedAt: string;
      updatedBy: string;
    }

    interface UpdateSettings {
      enabled: boolean;
      host: string;
      port: number;
      security: string;
      username: string;
      password?: string;
      clearPassword?: boolean;
      from: string;
      fromName: string;
    }

    interface TestResult {
      to: string;
      latencyMs: number;
      host: string;
      from: string;
    }

    interface AudienceCounts {
      all: number;
      normal: number;
      vip: number;
    }

    interface BroadcastPayload {
      audience: 'all' | 'normal' | 'vip';
      subject: string;
      content: string;
    }

    interface BroadcastFailure {
      userId: number;
      username: string;
      email: string;
      error: string;
    }

    interface BroadcastResult {
      audience: string;
      total: number;
      sent: number;
      failed: number;
      failures: BroadcastFailure[];
    }
  }
}
