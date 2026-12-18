import { request } from "@/utils/request";
import { loginWithEncryptedPassword } from "./loginCrypto";

/**
 * 后台管理员账号密码登录（POST /auth/admin-login）。
 * 普通用户即使密码正确也会被后端拒绝，无法进入后台。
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
      url: '/auth/admin-login',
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
