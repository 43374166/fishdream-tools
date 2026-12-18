/**
 * Namespace Api
 *
 * 激活码签发模块（后端 models.License / controllers.LicenseController）
 */
declare namespace Api {
  namespace License {
    /** 签发记录 */
    type LicenseRecord = {
      /** 主键 */
      id: CommonType.IdType;
      /** 买家编号，如 A-0007 */
      buyer: string;
      /** 买家名称 */
      name: string;
      /** 机器码，16 位小写十六进制；空 = 不绑定机器 */
      machine: string;
      /** 签发日期 YYYY-MM-DD */
      issued: string;
      /** 到期日期 YYYY-MM-DD；空 = 永久 */
      expires: string;
      /** 激活码 base64url(payload).base64url(签名) */
      licenseCode: string;
      /** 被签名的原始 JSON 字节 */
      payload: string;
      /** 备注 */
      remark: string;
      /** 签发人（后台用户 ID） */
      userId: number;
      /** 创建时间 */
      createTime: string;
      /** 更新时间 */
      updateTime: string;
    };

    /** 签发请求参数 */
    type LicenseIssueParams = {
      /** 买家编号（必填） */
      buyer: string;
      /** 买家名称 */
      name?: string;
      /** 机器码（可带横线/大写，服务端自动规范化） */
      machine?: string;
      /** 签发日期 YYYY-MM-DD，缺省今天 */
      issued?: string;
      /** 到期日期 YYYY-MM-DD；与 days 二选一 */
      expires?: string;
      /** 有效天数；<=0 且未填 expires 表示永久 */
      days?: number;
      /** 备注 */
      remark?: string;
    };

    /** 签发结果 */
    type LicenseIssueResult = {
      /** 激活码 */
      licenseCode: string;
      /** 被签名的原始 JSON 字节 */
      payload: string;
      /** 入库后的记录 */
      record: LicenseRecord;
    };

    /** 搜索参数 */
    type LicenseSearchParams = CommonType.RecordNullable<
      Pick<LicenseRecord, 'buyer' | 'machine'> & {
        /** 模糊关键字（买家/名称/机器码/备注） */
        keyword?: string;
        /** 创建时间下限 */
        startTime?: string;
        /** 创建时间上限 */
        endTime?: string;
      } & Api.Common.CommonSearchParams
    >;

    /** 记录列表 */
    type LicenseList = Api.Common.PaginatingQueryRecord<LicenseRecord>;

    /** 验签结果 */
    type LicenseVerifyResult = {
      /** 是否验签通过 */
      valid: boolean;
      /** 未通过原因 */
      reason?: string;
      /** 验签通过时的 payload */
      payload?: {
        v: number;
        buyer: string;
        name?: string;
        machine?: string;
        issued: string;
        expires?: string;
      };
    };

    /** 服务端签发公钥信息 */
    type LicensePublicKeyInfo = {
      /** 私钥是否就绪 */
      available: boolean;
      /** 当前签发公钥（一行 SPKI base64） */
      publicKey: string;
      /** 验证方（单文件 HTML 工具）内置公钥 */
      verifierPublicKey: string;
      /** 两者是否一致 —— 不一致说明签出的码无法在客户端激活 */
      matchesVerifier: boolean;
      /** 私钥文件路径 */
      privateKeyPath: string;
      /** 不可用时的原因 */
      error?: string;
    };
  }
}
