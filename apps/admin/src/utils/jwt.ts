// src/utils/jwtHelper.ts
import { jwtVerify, decodeJwt, type JWTPayload } from 'jose';

export class JwtHelper {
  /**
   * 解析JWT（不验证签名）
   * @param token JWT字符串
   * @returns 解析后的payload
   */
  static decode(token: string): JWTPayload {
    try {
      return decodeJwt(token);
    } catch (error) {
      throw new Error('JWT格式无效');
    }
  }

  /**
   * 验证并解析JWT
   * @param token JWT字符串
   * @param secret 密钥（可选）
   * @returns 验证后的payload
   */
  static async verify(token: string, secret?: string): Promise<JWTPayload> {
    try {
      const secretKey = secret ? new TextEncoder().encode(secret) : undefined;
      if (!secretKey) {
        throw new Error('缺少密钥');
      }
      const { payload } = await jwtVerify(token, secretKey);
      return payload;
    } catch (error) {
      throw new Error(`JWT验证失败: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * 检查JWT是否过期
   * @param payload 解析后的JWT payload
   * @returns 是否过期
   */
  static isExpired(payload: JWTPayload): boolean {
    const now = Math.floor(Date.now() / 1000);
    return !!payload.exp && payload.exp < now;
  }
}
