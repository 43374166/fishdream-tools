// Package auth 实现认证领域：账号密码登录、微信小程序登录与令牌续签。
//
// 分层约定（与 internal/order、internal/file 保持一致）：
//
//	handler —— 只做参数解析与响应封装，不出现 SQL
//	service —— 业务编排（口令校验 / 令牌签发全部委托 internal/platform/auth，不重复实现）
//	dto     —— 请求与响应结构，字段名即前端契约
//
// 本包**不修改** controllers/auth.go 的行为，只把同一套流程按层重组，
// 供 routes 层逐步替换（替换前后路径、请求体、响应体完全一致）。
package auth

// 请求与响应 DTO。
//
// 字段名（json）是前端硬契约：md2card 登录流程直接读取 data.token /
// data.accessToken / data.refreshToken / data.userId，且令牌**必须**带
// "Bearer " 前缀（前端原样存 localStorage 并回传）。重命名、去掉前缀或在
// 响应里加顶层 rows，都会破坏登录。

// LoginRequest 账号密码登录入参（POST /auth/login）。
//
// Password 有两种送达方式，二者都接受：
//
//  1. 密文（推荐，前端默认走这条）：先 GET /auth/login-key 拿到公钥，
//     用 RSA(PKCS#1 v1.5) 加密口令，base64 后放进 password，并回传 keyId。
//     明文不再出现在请求体、Nginx 日志或链路追踪里。
//  2. 明文：password 原样提交，KeyId 为空。保留是为了兼容尚未升级的调用方
//     （微信小程序、脚本、旧前端），服务端会打一条 warn 日志提醒。
//
// 不能用「password 是否像 base64」来自动识别两种模式：base64 字符集覆盖了
// 绝大多数明文口令，误判会把正常登录判成解密失败。因此以 KeyId / Key 字段为准。
type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
	// KeyId 加密时使用的密钥指纹（GET /auth/login-key 返回的 keyId）。
	KeyId string `json:"keyId"`
	// Key 兼容个别把公钥一起传上来的客户端，仅用于「本请求是否为密文」的判定。
	Key string `json:"key"`
	// Encrypted 显式声明密码是否已加密；未传时按 KeyId/Key 是否为空推断。
	Encrypted *bool `json:"encrypted"`
}

// IsEncrypted 判断本次请求的口令是否为密文。
func (r LoginRequest) IsEncrypted() bool {
	if r.Encrypted != nil {
		return *r.Encrypted
	}
	return r.KeyId != "" || r.Key != ""
}

// LoginKeyData GET /auth/login-key 的 data 载荷。
//
// PublicKey 是 PKIX(DER) 的 PEM，前端 jsencrypt 直接 setPublicKey(pem) 即可；
// ExpiresIn 告诉前端还能缓存多久（秒），到点前重新取一次。
type LoginKeyData struct {
	KeyId     string `json:"keyId"`
	PublicKey string `json:"publicKey"`
	Algorithm string `json:"algorithm"`
	ExpiresIn int    `json:"expiresIn"`
}

// WXLoginRequest 微信小程序登录入参（POST /auth/wx-login）。
type WXLoginRequest struct {
	Code string `json:"code"`
}

// WXSessionResponse 微信 jscode2session 响应（字段名与微信开放接口一致）。
type WXSessionResponse struct {
	OpenID     string `json:"openid"`
	SessionKey string `json:"session_key"`
	ErrCode    int    `json:"errcode"`
	ErrMsg     string `json:"errmsg"`
}

// TokenData 登录成功的 data 载荷。
//
// Username 带 omitempty：微信登录没有用户名，保持与旧实现一致（不输出该键）；
// 账号密码登录的用户名由平台层保证非空，因此该键必定存在。
type TokenData struct {
	AccessToken      string `json:"accessToken"`
	RefreshToken     string `json:"refreshToken"`
	Token            string `json:"token"`
	UserID           int    `json:"userId"`
	Username         string `json:"username,omitempty"`
	GiftVipDays      int    `json:"giftVipDays,omitempty"`
	GiftVipExpiresAt string `json:"giftVipExpiresAt,omitempty"`
}

// RefreshData 续签成功的 data 载荷。
//
// 与登录不同，旧实现的续签响应不返回 userId / username，这里保持不变。
type RefreshData struct {
	AccessToken  string `json:"accessToken"`
	RefreshToken string `json:"refreshToken"`
	Token        string `json:"token"`
}
