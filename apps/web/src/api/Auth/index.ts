import { request } from "@/utils/request";
import { loginWithEncryptedPassword } from "./loginCrypto";

/**
 * 账号密码登录（POST /auth/login）。
 *
 * 口令在这里加密后提交：先 POST /auth/login-key 取公钥（带缓存），
 * 再用 RSA 加密 password 并回传 keyId；密钥被轮换时自动重取重试一次。
 *
 * 登录页与 redux 都不需要知道加密细节 —— 它们照旧传明文的 PwdLoginForm。
 * 加密细节见 ./loginCrypto.ts。
 */
export const fetchLogin = async (data: Api.Auth.PwdLoginForm) => {
  return loginWithEncryptedPassword<Api.Auth.LoginToken>(data, payload =>
    request<Api.Auth.LoginToken>({
      url: '/auth/login',
      method: 'post',
      headers: {
        isToken: false,
        // 不用 request.ts 里那套「整包 AES + RSA 换密钥」机制：
        // 它由 VITE_APP_ENCRYPT 总开关控制且后端没有对应实现，
        // 这里的加密是登录专用的（见 loginCrypto.ts 的协议说明）。
        isEncrypt: false,
        // 密钥轮换后重试会连发两次请求，不能被「防重复提交」拦掉
        repeatSubmit: false
      },
      data: payload
    })
  );
};

export const sendRegisterCode = (email: string) =>
  request<boolean>({
    url: '/auth/email-code',
    method: 'post',
    data: { email },
    headers: {
      isToken: false,
      repeatSubmit: false,
    },
  });

export const registerAccount = (data: Api.Auth.RegisterPayload) =>
  request<Api.Auth.LoginToken>({
    url: '/auth/register',
    method: 'post',
    data,
    headers: {
      isToken: false,
      repeatSubmit: false,
    },
  });

export const sendPasswordResetCode = (account: string) =>
  request<boolean>({
    url: '/auth/password-reset-code',
    method: 'post',
    data: { account },
    headers: {
      isToken: false,
      repeatSubmit: false,
    },
  });

export const resetPassword = (data: Api.Auth.ResetPasswordPayload) =>
  request<boolean>({
    url: '/auth/reset-password',
    method: 'post',
    data,
    headers: {
      isToken: false,
      repeatSubmit: false,
    },
  });

export const createQRLogin = () =>
  request<Api.Auth.QRCreateData>({
    url: '/auth/qr/create',
    method: 'post',
    headers: {
      isToken: false,
      repeatSubmit: false,
    },
  });

export const fetchQRLoginStatus = (sessionId: string, pollSecret: string) =>
  request<Api.Auth.QRStatusData>({
    url: '/auth/qr/status',
    method: 'get',
    params: { sessionId, pollSecret },
    headers: {
      isToken: false,
      repeatSubmit: false,
    },
  });

export const fetchQQLoginAvailability = () =>
  request<Api.Auth.QQAvailability>({
    url: '/auth/qq/availability',
    method: 'get',
    headers: {
      isToken: false,
    },
  });

export const startQQLogin = (from?: string) =>
  request<Api.Auth.QQAuthorizeResponse>({
    url: '/auth/qq/authorize',
    method: 'post',
    data: { from: from || '/' },
    headers: {
      isToken: false,
      repeatSubmit: false,
    },
  });

export const createQQQRLogin = (from?: string) =>
  request<Api.Auth.QQQRCreateResponse>({
    url: '/auth/qq/qr/create',
    method: 'post',
    data: { from: from || '/' },
    headers: {
      isToken: false,
      repeatSubmit: false,
    },
  });

export const fetchQQQRLoginStatus = (sessionId: string, pollSecret: string) =>
  request<Api.Auth.QQQRStatusResponse>({
    url: '/auth/qq/qr/status',
    method: 'post',
    data: { sessionId, pollSecret },
    headers: {
      isToken: false,
      repeatSubmit: false,
    },
  });

export const exchangeQQLogin = (ticket: string) =>
  request<Api.Auth.QQExchangeResponse>({
    url: '/auth/qq/exchange',
    method: 'post',
    data: { ticket },
    headers: {
      isToken: false,
      repeatSubmit: false,
    },
  });

/** 当前登录账号发起 QQ 绑定授权（需要登录态）。 */
export const startQQBind = () =>
  request<Api.Auth.QQAuthorizeResponse>({
    url: '/auth/qq/bind',
    method: 'post',
    headers: {
      repeatSubmit: false,
    },
  });

/** 当前登录账号解绑 QQ。 */
export const unbindQQ = () =>
  request<boolean>({
    url: '/auth/qq/unbind',
    method: 'post',
    headers: {
      repeatSubmit: false,
    },
  });
