import JSEncrypt from 'jsencrypt';

/**
 * 登录口令加密的纯函数部分。
 *
 * 刻意不引入任何请求层依赖（@/utils/request、axios 等），只依赖 jsencrypt：
 *   - 这一层是「密码学原语」，越薄越好审；
 *   - 可以被 Node 直接打包运行，用于「前端加密 → 后端解密」的端到端验证。
 *
 * 协议：base64( RSA-PKCS#1v1.5( 明文口令的 UTF-8 字节 ) )
 * 服务端用 crypto/rsa 的 DecryptPKCS1v15 解出来就是原始 UTF-8 字节。
 */

/** 服务端返回的公钥载荷（GET /auth/login-key 的 data） */
export interface LoginKey {
  /** 公钥指纹，加密后随登录请求回传，服务端据此选私钥 */
  keyId: string;
  /** PKIX(DER) 的 PEM，jsencrypt 可直接 setPublicKey */
  publicKey: string;
  /** "RSA-2048/PKCS1v15"；"none" 表示服务端未启用加密 */
  algorithm: string;
  /** 建议缓存秒数（= 服务端密钥轮换周期） */
  expiresIn: number;
}

/** PKCS#1 v1.5 的填充开销：0x00 0x02 <随机非零> 0x00，至少 11 字节 */
const PKCS1_OVERHEAD = 11;

/** jsencrypt 内部 BigInteger 的最小接口 */
interface BigIntegerLike {
  toString(radix: number): string;
}
interface BigIntegerCtor {
  new (value: string, radix: number): BigIntegerLike;
}

/**
 * jsencrypt 内部 RSAKey 的最小接口。
 *
 * 注意 `getKey()` 返回的**就是** RSAKey 本身（JSEncryptRSAKey 继承自 RSAKey），
 * 它的 `getPublicKey()` 是「导出 PEM 字符串」而不是「取公钥对象」——
 * 这里要的是前者（对象），所以直接用 getKey() 的返回值。
 */
interface RsaPublicKey {
  n: BigIntegerLike & { bitLength(): number; constructor: BigIntegerCtor };
  doPublic(x: BigIntegerLike): BigIntegerLike | null;
}
interface JsEncryptWithKey {
  getKey(): RsaPublicKey;
}

/** 明文按 UTF-8 编码后的字节数 */
export function utf8ByteLength(input: string): number {
  return new TextEncoder().encode(input).length;
}

/**
 * 直接构造 PKCS#1 v1.5 填充块并做 RSA 运算，**绕过 jsencrypt 自己的字符串编码**。
 *
 * 为什么不直接用 `new JSEncrypt().encrypt(str)`：它的 UTF-8 编码有两个真实缺陷
 * （见 jsencrypt/lib/lib/jsbn/rsa.js 的 pkcs1pad2，它是逐 UTF-16 码元
 * `s.charCodeAt(i--)` 处理的）：
 *
 *   1. **星平面字符错编成 CESU-8**：emoji 这类码点被拆成高低代理项、各编 3 字节，
 *      服务端拿到的是 `ED A0 BD ED B4 91` 这种非法 UTF-8（已实测复现）。
 *   2. **「先转 latin1 再过 encrypt()」也不行**：128~255 的字节会被它再按 UTF-8
 *      编一次，1 个字节变 2 个，"中文" 解出来是 "ä¸­æ\x96\x87"（已实测复现）。
 *
 * 这里改成：明文先编成 UTF-8 字节，再自己拼填充块（全是 0~255 的数值），
 * 直接调用 rsa.doPublic，全程不经过任何字符串编码，上面两个问题都不存在。
 * 语义与 Go 的 rsa.EncryptPKCS1v15 / DecryptPKCS1v15 完全对齐。
 *
 * @returns 定长大端字节串（长度 = 密钥字节数，2048 位即 256 字节）
 */
export function pkcs1v15Encrypt(rsaPub: RsaPublicKey, message: Uint8Array): Uint8Array {
  const keyBytes = Math.ceil(rsaPub.n.bitLength() / 8);
  if (message.length > keyBytes - PKCS1_OVERHEAD) {
    throw new Error(
      `明文过长：${message.length} 字节，${keyBytes * 8} 位密钥最多 ${keyBytes - PKCS1_OVERHEAD} 字节`
    );
  }

  const block = new Uint8Array(keyBytes);
  block[0] = 0x00;
  block[1] = 0x02; // 块类型 2 = 公钥加密

  // 随机非零填充：用 WebCrypto 取随机源（不用 Math.random）
  const padLen = keyBytes - message.length - 3;
  const pad = new Uint8Array(padLen + (padLen % 2)); // 偶数长度便于一次取满
  crypto.getRandomValues(pad);
  for (let i = 0; i < padLen; i++) {
    block[2 + i] = pad[i] === 0 ? 1 : pad[i]; // 填充字节不允许为 0
  }
  block[2 + padLen] = 0x00; // 分隔符
  block.set(message, 3 + padLen);

  // 大端字节串 -> 十六进制 -> jsencrypt 的 BigInteger
  // 用模数自身的构造器，避免深引 jsencrypt 内部模块（其 package.json 的 exports
  // 只暴露了包根，深路径导入会在打包时解析失败）
  let hex = '';
  for (let i = 0; i < block.length; i++) {
    hex += (block[i] < 16 ? '0' : '') + block[i].toString(16);
  }
  const BigInteger = rsaPub.n.constructor;
  const c = rsaPub.doPublic(new BigInteger(hex, 16));
  if (c == null) throw new Error('RSA 运算失败');

  // 定长输出：左侧补零到 keyBytes
  const out = new Uint8Array(keyBytes);
  let hexC = c.toString(16);
  if (hexC.length > keyBytes * 2) hexC = hexC.slice(-keyBytes * 2);
  hexC = hexC.padStart(keyBytes * 2, '0');
  for (let i = 0; i < keyBytes; i++) {
    out[i] = parseInt(hexC.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * RSA 加密口令，返回 base64 密文。
 *
 * 失败返回 null（公钥格式非法、明文超过密钥容量等），调用方应回落明文提交 ——
 * 加密是为了少一处明文暴露，不该让登录本身不可用。
 */
export function encryptWithPublicKey(plain: string, publicKeyPem: string): string | null {
  if (!plain || !publicKeyPem) return null;
  try {
    const encryptor = new JSEncrypt();
    encryptor.setPublicKey(publicKeyPem);

    // 复用 jsencrypt 解析 PEM 的成果（getKey() 返回的就是 RSAKey），但绕开它的字符串编码层
    const rsaPub = (encryptor as unknown as JsEncryptWithKey).getKey();
    const cipher = pkcs1v15Encrypt(rsaPub, new TextEncoder().encode(plain));

    let binary = '';
    const CHUNK = 8192;
    for (let i = 0; i < cipher.length; i += CHUNK) {
      binary += String.fromCharCode(...cipher.subarray(i, i + CHUNK));
    }
    return btoa(binary);
  } catch {
    return null;
  }
}
