/**
 * Namespace Api
 *
 * All backend api type
 */
declare namespace Api {
  /**
   * namespace Auth
   *
   * backend api module: "Auth"
   */
  namespace Auth {
    /** password login form */
    interface PwdLoginForm extends LoginForm {
      /** 用户名 */
      username?: string;
      /**
       * 密码。
       *
       * 表单里是明文；提交前由 src/api/Auth/loginCrypto.ts 换成
       * base64(RSA-PKCS#1v1.5(明文))，并补上 keyId。服务端两种都接受。
       */
      password?: string;
      /** 本次加密使用的公钥指纹（GET /auth/login-key 返回的 keyId） */
      keyId?: string;
    }

    /**
     * GET /auth/login-key 的 data：登录口令加密用的公钥。
     *
     * algorithm 为 "none" 表示服务端未启用加密，前端应回落明文提交。
     */
    interface LoginKeyData {
      /** 公钥指纹，加密后随登录请求回传，服务端据此选私钥 */
      keyId: string;
      /** PKIX(DER) 的 PEM 公钥，jsencrypt 可直接 setPublicKey */
      publicKey: string;
      /** 例："RSA-2048/PKCS1v15" */
      algorithm: string;
      /** 建议缓存秒数（= 服务端密钥轮换周期） */
      expiresIn: number;
    }


    interface LoginToken {
      /** 令牌 */
      token?: string;
      accessToken?: string;
      refreshToken?: string;
      userId?: number;
      username?: string;
      giftVipDays?: number;
      giftVipExpiresAt?: string;
    }

    interface RegisterPayload {
      username: string;
      password: string;
      email: string;
      phone?: string;
      emailCode: string;
    }

    interface ResetPasswordPayload {
      account: string;
      emailCode: string;
      newPassword: string;
    }

    interface QRCreateData {
      sessionId: string;
      pollSecret: string;
      expiresAt: string;
      deepLink: string;
    }

    interface QRStatusData {
      status: 'pending' | 'scanned' | 'confirmed' | 'consumed' | 'expired' | 'cancelled';
      expiresAt: string;
      token?: LoginToken;
    }

    interface QQAvailability {
      enabled: boolean;
      configured: boolean;
    }

    interface QQAuthorizeResponse {
      authorizeUrl: string;
    }

    interface QQQRCreateResponse {
      sessionId: string;
      pollSecret: string;
      authorizeUrl: string;
      expiresAt: string;
    }

    interface QQQRStatusResponse {
      status: 'pending' | 'confirmed' | 'expired' | 'cancelled' | 'failed' | 'consumed';
      expiresAt: string;
      token?: LoginToken;
      redirectPath?: string;
      errorCode?: string;
      message?: string;
    }

    interface QQExchangeResponse extends LoginToken {
      redirectPath: string;
    }
  }
}

