import { request } from "@/utils/request";

/**
 * 签发激活码（签名在服务端完成，前端永远拿不到私钥）
 */
export function fetchIssueLicense(data: Api.License.LicenseIssueParams) {
  return request<Api.License.LicenseIssueResult>({
    url: "/license/issue",
    method: "post",
    data,
  });
}

/**
 * 查询签发记录
 */
export function fetchGetLicenseList(params: Api.License.LicenseSearchParams) {
  return request<Api.License.LicenseList>({
    url: "/license/list",
    method: "get",
    params,
  });
}

/**
 * 删除签发记录
 */
export function fetchDeleteLicense(id: CommonType.IdType) {
  return request<boolean>({
    url: "/license/" + id,
    method: "delete",
  });
}

/**
 * 服务端验签（自检 / 售后排查）
 */
export function fetchVerifyLicense(code: string) {
  return request<Api.License.LicenseVerifyResult>({
    url: "/license/verify",
    method: "post",
    data: { code },
  });
}

/**
 * 查询服务端当前签发公钥（可公开），用于核对是否与验证方内置公钥一致
 */
export function fetchGetLicensePublicKey() {
  return request<Api.License.LicensePublicKeyInfo>({
    url: "/license/public-key",
    method: "get",
  });
}
