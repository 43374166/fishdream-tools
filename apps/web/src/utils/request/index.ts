import axios from 'axios';
import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { BACKEND_ERROR_CODE, REQUEST_CANCELED_CODE, createFlatRequest } from '../Axios';
import {
  getRefreshToken,
  getToken,
  removeRefreshToken,
  removeToken,
  setRefreshToken,
  setToken,
} from '../storage';
import { getServiceBaseURL } from '@/utils/service';
import { CryptoHelper } from '@/utils/crypto';
import { decrypt, encrypt } from '../jsencrypt';
import { getAuthorization, showErrorMsg } from './shared';
import type { RequestInstanceState } from './type';
import { BACKEND_ERROR_CODE_500 } from '../Axios/constant';
import { store } from '@/store/store';
import { logout as logoutAction, setSessionTokens } from '@/store/authSlice';
import { showLogoutModal as showLogoutModalAction } from '@/store/logoutModalSlice';
import { invalidateUserMenuCache } from '../menuCache';

const encryptHeader = 'encrypt-key';
const isHttpProxy = import.meta.env.DEV && import.meta.env.VITE_HTTP_PROXY === 'Y';
const { baseURL } = getServiceBaseURL(import.meta.env as any, isHttpProxy);

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  __refreshRetried?: boolean;
}

interface RefreshTokenPayload {
  accessToken?: string;
  refreshToken?: string;
  token?: string;
}

let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    throw new Error('缺少 refresh token');
  }
  if (!refreshPromise) {
    refreshPromise = axios
      .post<App.Service.Response>(
        `${baseURL}/auth/refresh-token`,
        undefined,
        {
          timeout: 15000,
          headers: {
            Authorization: refreshToken,
            Clientid: import.meta.env.VITE_APP_CLIENT_ID,
          },
        }
      )
      .then((response) => {
        if (String(response.data.code) !== import.meta.env.VITE_SERVICE_SUCCESS_CODE) {
          throw new Error(response.data.msg || '刷新登录状态失败');
        }
        const payload = (response.data.data ?? {}) as RefreshTokenPayload;
        const accessToken = payload.accessToken || payload.token;
        if (!accessToken) {
          throw new Error('刷新登录状态失败：服务端未返回 access token');
        }
        setToken(accessToken);
        if (payload.refreshToken) {
          setRefreshToken(payload.refreshToken);
        }
        store.dispatch(
          setSessionTokens({
            token: accessToken,
            refreshToken: payload.refreshToken,
          })
        );
        return accessToken;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

function isRefreshRequest(url?: string) {
  return Boolean(url?.includes('/auth/refresh-token'));
}

// 显示退出登录Modal的函数
function showLogoutModal(message: string) {
  store.dispatch(showLogoutModalAction(message));
}

/**
 * 登录态失效时的统一收敛点（401 / token 过期 / 账号被停用）。
 *
 * 只做「清状态」这一件事，**绝不在这里 navigate**：
 * 跳转由路由守卫（RequireAuth）依据 isLogin 完成。之前是
 * 「拦截器弹 Modal + Modal 里倒计时 5 秒再跳」，期间任何一次重试都会把
 * 倒计时重置回 5 秒，于是 Modal 永远走不完、页面也永远不跳 ——
 * 表现就是首页一直闪、只有手动刷新才进登录页。
 *
 * 现在清完状态当帧就会重定向，Modal 退化成一句提示。
 */
let sessionExpiring = false;

function expireSession(message: string) {
  // 已经登出（或正在登出）就不再重复处理：并发请求会同时 401，
  // 没有这道判断会连弹好几次提示。
  if (sessionExpiring || !store.getState().auth.isLogin) return;
  sessionExpiring = true;

  try {
    removeToken();
    removeRefreshToken();
    store.dispatch(logoutAction());       // 清 token + isLogin（含 localStorage）
    invalidateUserMenuCache();            // 菜单缓存必须一起失效，否则下次登录还是旧权限
    showLogoutModal(message);
  } finally {
    sessionExpiring = false;
  }
}

export const request = createFlatRequest<App.Service.Response, RequestInstanceState>(
  {
    baseURL,
    'axios-retry': {
      retries: 0
    }
  },
  {
    async onRequest(config) {
      const isToken = config.headers?.isToken === false;
      // set token
      const token = getToken();
      if (token && !isToken) {
        const Authorization = getAuthorization();
        Object.assign(config.headers, { Authorization });
      }

      // 客户端 ID
      config.headers.Clientid = import.meta.env.VITE_APP_CLIENT_ID;

      handleRepeatSubmit(config);

      handleEncrypt(config);

      // FormData数据去请求头Content-Type
      if (config.data instanceof FormData) {
        delete config.headers['Content-Type'];
      }

      return config;
    },
    isBackendSuccess(response) {
      // when the backend response code is "0000"(default), it means the request is success
      // to change this logic by yourself, you can modify the `VITE_SERVICE_SUCCESS_CODE` in `.env` file
      return String(response.data.code) === import.meta.env.VITE_SERVICE_SUCCESS_CODE;
    },
    async onBackendFail(response, instance) {

      const responseCode = String(response.data.code);

      // when the backend response code is in `modalLogoutCodes`, it means the user will be logged out by displaying a modal
      const modalLogoutCodes = import.meta.env.VITE_SERVICE_MODAL_LOGOUT_CODES?.split(',') || [];
      if (modalLogoutCodes.includes(responseCode)) {
        // 先按上面的统一路径清掉登录态（守卫会立刻跳登录页），再记提示文案
        expireSession(response.data.msg || '登录状态已失效，请重新登录');
        return null;
      }

      // when the backend response code is in `expiredTokenCodes`, it means the token is expired, and refresh token
      // the api `refreshToken` can not return error code in `expiredTokenCodes`, otherwise it will be a dead loop, should return `logoutCodes` or `modalLogoutCodes`
      const expiredTokenCodes = import.meta.env.VITE_SERVICE_EXPIRED_TOKEN_CODES?.split(',') || [];
      if (expiredTokenCodes.includes(responseCode)) {
        try {
          const accessToken = await refreshAccessToken();
          const config = response.config as RetryableRequestConfig;
          if (config.__refreshRetried) {
            throw new Error('请求在刷新令牌后仍被拒绝');
          }
          config.__refreshRetried = true;
          Object.assign(config.headers, { Authorization: accessToken });
          return instance.request(config) as Promise<AxiosResponse>;
        } catch {
          expireSession('登录状态已过期，请重新登录');
          return null;
        }
      }

      return null;
    },
    transformBackendResponse(response) {
      if (import.meta.env.VITE_APP_ENCRYPT === 'Y') {
        // 加密后的 AES 秘钥
        const keyStr = response.headers[encryptHeader];
        // 加密
        if (keyStr && keyStr !== '') {
          const data = String(response.data);
          // 请求体 AES 解密
          const base64Str = decrypt(keyStr);
          // base64 解码 得到请求头的 AES 秘钥
          const aesKey = CryptoHelper.decryptBase64(base64Str.toString());
          // aesKey 解码 data
          const decryptData = CryptoHelper.decryptWithAes(data, aesKey);
          // 将结果 (得到的是 JSON 字符串) 转为 JSON
          response.data = JSON.parse(decryptData);
        }
      }

      // 二进制数据则直接返回
      if (response.request.responseType === 'blob' || response.request.responseType === 'arraybuffer') {
        return response.data;
      }

      if (response.data.rows) {
        return response.data;
      }

      return response.data.data;
    },
    async onError(error) {
      // when the request is fail, you can show error message

      if (error.code === REQUEST_CANCELED_CODE) {
        return;
      }

      if(error.response?.status === 401) {
        if (!isRefreshRequest(error.config?.url)) {
          try {
            const accessToken = await refreshAccessToken();
            const config = error.config as RetryableRequestConfig | undefined;
            if (config && !config.__refreshRetried) {
              config.__refreshRetried = true;
              Object.assign(config.headers, { Authorization: accessToken });
              return axios.request(config);
            }
          } catch {
            // Fall through to the unified session-expiry path.
          }
        }
        expireSession(error.response?.data?.msg || '您的登录已过期，请重新登录');
        return;
      }

      let message = error.message;

      let backendErrorCode = '';
      console.log('error', error.code);

      // get backend error message and code
      if (error.code === BACKEND_ERROR_CODE || error.code === BACKEND_ERROR_CODE_500) {
        message = error.response?.data?.msg || message;
        backendErrorCode = String(error.response?.data?.code || '');
      }

      // the error message is displayed in the modal
      const modalLogoutCodes = import.meta.env.VITE_SERVICE_MODAL_LOGOUT_CODES?.split(',') || [];
      if (modalLogoutCodes.includes(backendErrorCode)) {
        return;
      }

      // when the token is expired, refresh token and retry request, so no need to show error message
      const expiredTokenCodes = import.meta.env.VITE_SERVICE_EXPIRED_TOKEN_CODES?.split(',') || [];
      if (expiredTokenCodes.includes(backendErrorCode)) {
        return;
      }

      showErrorMsg(request.state, message);
    }
  }
);

function handleRepeatSubmit(config: InternalAxiosRequestConfig) {
  // 是否需要防止数据重复提交
  const isRepeatSubmit = config.headers?.repeatSubmit === false;

  if (!isRepeatSubmit && (config.method === 'post' || config.method === 'put')) {
    const requestObj = {
      url: config.url!,
      data: typeof config.data === 'object' ? JSON.stringify(config.data) : config.data,
      time: new Date().getTime()
    };
    const sessionObj = JSON.parse(sessionStorage.getItem('sessionObj') || '{}');
    if (!sessionObj) {
      sessionStorage.setItem('sessionObj', JSON.stringify(requestObj));
    } else {
      const s_url = sessionObj.url; // 请求地址
      const s_data = sessionObj.data; // 请求数据
      const s_time = sessionObj.time; // 请求时间
      const interval = 500; // 间隔时间(ms)，小于此时间视为重复提交
      if (s_data === requestObj.data && requestObj.time - s_time < interval && s_url === requestObj.url) {
        const message = '数据正在处理，请勿重复提交';
        // eslint-disable-next-line no-console
        console.warn(`[${s_url}]: ${message}`);
        throw new Error(message);
      }
      sessionStorage.setItem('sessionObj', JSON.stringify(requestObj));
    }
  }
}

function handleEncrypt(config: InternalAxiosRequestConfig) {
  // 是否需要加密
  const isEncrypt = config.headers?.isEncrypt === 'true';

  if (import.meta.env.VITE_APP_ENCRYPT === 'Y') {
    // 当开启参数加密
    if (isEncrypt && (config.method === 'post' || config.method === 'put')) {
      // 生成一个 AES 密钥
      const aesKey = CryptoHelper.generateAesKey();
      config.headers[encryptHeader] = encrypt(CryptoHelper.encryptBase64(aesKey));
      config.data =
        typeof config.data === 'object'
          ? CryptoHelper.encryptWithAes(JSON.stringify(config.data), aesKey)
          : CryptoHelper.encryptWithAes(config.data, aesKey);
    }
  }
}
