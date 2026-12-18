import { request } from '@/utils/request';
import { encryptWithPublicKey, type LoginKey } from './loginCryptoCore';

export type { LoginKey };
export { encryptWithPublicKey };

/**
 * 登录口令的传输加密（编排层）。
 *
 * 背景：HTTPS 只保护链路，TLS 终止点之后（Nginx access log、WAF、网关请求镜像、
 * APM 里被记下的 body）口令仍然是明文，而这些东西往往长期留存。所以在应用层
 * 再加密一次，让「口令」与「可见的请求体」分开。
 *
 * 协议（与后端 internal/platform/cryptoutil 对应）：
 *   1. POST /auth/login-key  → { keyId, publicKey(PEM), algorithm, expiresIn }
 *   2. password = base64( RSA-PKCS#1v1.5( 明文口令 ) )，并回传 keyId
 *   3. 服务端用 keyId 选私钥解密；私钥只在服务端内存里，并按周期轮换
 *
 * 前端不持有任何私钥 —— 这一点是这套方案与「内置固定密钥」方案的本质区别：
 * 后者把私钥随 JS 一起发给所有人，只能算混淆。
 *
 * 加解密原语在 ./loginCryptoCore.ts（无请求层依赖，可单独在 Node 里跑端到端验证）。
 */

/** 后端在密钥已轮换时返回的固定文案（internal/auth/handler.go） */
const KEY_EXPIRED_MESSAGE = '登录加密密钥已刷新';

/** 缓存兜底 TTL：服务端没给 expiresIn 时用 5 分钟 */
const DEFAULT_TTL_MS = 5 * 60 * 1000;
/** 缓存安全余量：比服务端周期早 60 秒失效，避免踩着轮换点提交 */
const TTL_SAFETY_MS = 60 * 1000;

let cache: { key: LoginKey; expiresAt: number } | null = null;
/** 并发去重：登录页可能同时触发多次取公钥，共用同一个请求 */
let inflight: Promise<LoginKey | null> | null = null;

/** 登录请求体（在 Api.Auth.PwdLoginForm 之上补上加密标记） */
type LoginPayload = Api.Auth.PwdLoginForm & { keyId?: string; encrypted?: boolean };

/** 登录接口的最小返回形状（与 fetchLogin / request 的 FlatResponseData 一致） */
interface LoginResult<T> {
  data?: T | null;
  error?: unknown;
}

/** 清掉公钥缓存（密钥过期重试、或退出登录时调用） */
export function clearLoginKeyCache() {
  cache = null;
}

/**
 * 取服务端当前公钥（带缓存 + 并发去重）。
 *
 * 返回 null 表示「本次不要加密」：服务端未启用加密（algorithm=none）、
 * 或公钥接口本身不可用。调用方据此回落明文，不能因为加密把登录卡死。
 */
export async function fetchLoginKey(force = false): Promise<LoginKey | null> {
  if (!force && cache && Date.now() < cache.expiresAt) return cache.key;
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const { data, error } = await request<LoginKey>({
        url: '/auth/login-key',
        method: 'post',
        headers: {
          isToken: false,
          repeatSubmit: false
        }
      });
      if (error || !data?.publicKey || data.algorithm === 'none') return null;

      const ttl = data.expiresIn > 0 ? data.expiresIn * 1000 : DEFAULT_TTL_MS;
      cache = {
        key: data,
        expiresAt: Date.now() + Math.max(ttl - TTL_SAFETY_MS, 30 * 1000)
      };
      return data;
    } catch {
      // 网络异常等：当作「本次不加密」处理，交给登录接口自己报错
      return null;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

/**
 * 带加密的登录：构造密文口令 → 调用登录接口 → 密钥失效时换新公钥重试一次。
 *
 * @param form     登录表单（明文口令）
 * @param submit   真正发请求的函数，由 @/api/Auth 传入，避免这里反向依赖 API 层
 */
export async function loginWithEncryptedPassword<T>(
  form: Api.Auth.PwdLoginForm,
  submit: (payload: LoginPayload) => Promise<LoginResult<T>>
): Promise<LoginResult<T>> {
  const first = await submitWithKey(form, submit, false);

  // 只有「服务端说密钥过期」才重试：其它错误（密码错、账号停用）重试没有意义，
  // 反而会把登录失败次数翻倍，撞上后端的失败锁定。
  if (first.data != null || !isKeyExpired(first.error)) return first;

  clearLoginKeyCache();
  return submitWithKey(form, submit, true);
}

async function submitWithKey<T>(
  form: Api.Auth.PwdLoginForm,
  submit: (payload: LoginPayload) => Promise<LoginResult<T>>,
  force: boolean
): Promise<LoginResult<T>> {
  const key = await fetchLoginKey(force);
  if (!key) {
    // 服务端未启用加密 / 公钥取不到：明文提交，保证登录可用
    return submit({ ...form });
  }

  const cipher = encryptWithPublicKey(form.password ?? '', key.publicKey);
  if (!cipher) return submit({ ...form });

  return submit({ ...form, password: cipher, keyId: key.keyId });
}

function isKeyExpired(error: unknown): boolean {
  const message =
    typeof error === 'string' ? error : (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message.includes(KEY_EXPIRED_MESSAGE);
}
