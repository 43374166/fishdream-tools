package license

import "FishDreamGo/internal/models"

// 请求与响应 DTO。
//
// 字段名（json）是前端契约：md2card/src/api/License/index.ts 直接依赖，
// 重命名即破坏签发、列表、验签与公钥自检。

// IssueParams 签发请求体（POST /license/issue）。
//
// 与历史 models.LicenseIssueParams 完全一致：buyer 必填，其余可选。
type IssueParams struct {
	Buyer   string `json:"buyer" binding:"required"` // 买家编号
	Name    string `json:"name"`                     // 买家名称
	Machine string `json:"machine"`                  // 机器码（可带横线/大写，服务端自动规范化）
	Issued  string `json:"issued"`                   // 签发日期，缺省为今天
	Expires string `json:"expires"`                  // 到期日期；与 Days 二选一
	Days    int    `json:"days"`                     // 有效天数；<=0 且未填 Expires 表示永久
	Remark  string `json:"remark"`                   // 备注
}

// IssueInput 签发入参：由 handler 解析请求并从令牌注入签发人后交给 service。
type IssueInput struct {
	UserID  int    // 签发人（后台用户 ID），仅用于留痕
	Buyer   string // 买家编号（必填，≤64 字）
	Name    string // 买家名称（≤128 字）
	Machine string // 机器码（可带横线/空格/大写，服务端规范化后校验；空 = 不绑定机器）
	Issued  string // 签发日期 YYYY-MM-DD，缺省为今天
	Expires string // 到期日期 YYYY-MM-DD；与 Days 二选一
	Days    int    // 有效天数；<=0 且未填 Expires 表示永久
	Remark  string // 备注（≤255 字）
}

// IssueResult 签发结果：对应 data.{licenseCode,payload,record}。
type IssueResult struct {
	LicenseCode string   `json:"licenseCode"` // 激活码 base64url(payload).base64url(签名)
	Payload     string   `json:"payload"`     // 被签名的原始 JSON 字节
	Record      *License `json:"record"`      // 落库留痕记录
}

// ListQuery 签发记录列表查询入参（分页与排序白名单由 handler 解析）。
type ListQuery struct {
	PageNum  int
	PageSize int
	// UserID 只看某个签发人的记录：签发记录绑定签发人，谁签的只能查谁签的。
	// 由 handler 从登录令牌注入；<=0 表示不限制（仅供内部调用，HTTP 入口不会传 0）。
	UserID    int
	Buyer     string // 买家编号模糊搜索
	Machine   string // 机器码模糊搜索（已由 handler 规范化）
	Keyword   string // 买家/名称/机器码/备注 四列模糊搜索
	StartTime string // create_time >=
	EndTime   string // create_time <=
	OrderBy   string // 已过白名单的列名
	SortOrder string // ASC / DESC
}

// ListResult 列表结果。
type ListResult struct {
	Rows  []License
	Total int64
}

// VerifyResult 验签结果：
//
//	通过：data = {"valid":true,"payload":{...}}
//	失败：data = {"valid":false,"reason":"..."}
type VerifyResult struct {
	Valid   bool                   `json:"valid"`
	Reason  string                 `json:"reason,omitempty"`  // 失败原因（可直接展示给售后排查）
	Payload *models.LicensePayload `json:"payload,omitempty"` // 验签通过后的 payload
}

// PublicKeyInfo 签发公钥自检信息（公钥可公开，不含任何私钥内容）。
type PublicKeyInfo struct {
	Available         bool   `json:"available"`         // 签发私钥是否就绪
	PublicKey         string `json:"publicKey"`         // 当前私钥对应公钥（一行 SPKI base64）
	VerifierPublicKey string `json:"verifierPublicKey"` // 验证方（单文件 HTML 工具）内置公钥
	MatchesVerifier   bool   `json:"matchesVerifier"`   // 两者是否一致，不一致则签出的码无法在客户端激活
	PrivateKeyPath    string `json:"privateKeyPath"`    // 私钥文件位置（只有路径，没有内容）
	Error             string `json:"error,omitempty"`   // 不可用原因（只有可读描述，绝无密钥内容）
}
