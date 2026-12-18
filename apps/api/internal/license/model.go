// Package license 实现激活码签发领域：实体、数据访问、签发/验签编排与 HTTP 接口。
//
// 分层约定（与 internal/order、internal/file 保持一致）：
//
//	handler    —— 只做参数解析与响应封装，不出现 SQL
//	service    —— 入参校验、签名与验签编排，不依赖 gin
//	repository —— 全部 SQL，返回领域对象
//
// 密码学细节全部复用 utils 包（SignLicense / VerifyLicense / LoadLicensePrivateKey /
// EncodeECPublicKeySPKI / VerifierPublicKeyBase64），本领域不重新实现任何加密算法。
// 私钥只存在于服务端，签名全部在服务端完成，浏览器永远拿不到私钥。
package license

// License 激活码签发记录（原 models.License，随领域迁移至此）。
//
// 用途：换机重发、续期、售后查询 —— 每次签发都会写一条，永久留痕。
// gorm 与 json 标签保持与历史完全一致：表结构（license_records）与接口字段
// 都是前端契约（md2card/src/api/License/index.ts）。
type License struct {
	ID          *uint  `gorm:"primaryKey;type:int;column:id" json:"id"`
	Buyer       string `gorm:"type:varchar(64);column:buyer;not null;index" json:"buyer"`                // 买家编号，如 A-0007
	Name        string `gorm:"type:varchar(128);column:name;not null;default:''" json:"name"`            // 买家名称
	Machine     string `gorm:"type:varchar(32);column:machine;not null;default:'';index" json:"machine"` // 机器码，16 位小写十六进制；空 = 不绑定机器
	Issued      string `gorm:"type:varchar(16);column:issued;not null" json:"issued"`                    // 签发日期 YYYY-MM-DD
	Expires     string `gorm:"type:varchar(16);column:expires;not null;default:''" json:"expires"`       // 到期日期 YYYY-MM-DD；空 = 永久
	LicenseCode string `gorm:"type:text;column:license_code;not null" json:"licenseCode"`                // 激活码 base64url(payload).base64url(签名)
	Payload     string `gorm:"type:text;column:payload;not null" json:"payload"`                         // 被签名的原始 JSON 字节（base64url 解码后即此串）
	Remark      string `gorm:"type:varchar(255);column:remark;not null;default:''" json:"remark"`        // 备注（渠道、订单号等）
	UserID      int    `gorm:"type:int;column:user_id;not null;default:0" json:"userId"`                 // 签发人（后台用户 ID）
	CreateTime  string `gorm:"type:varchar(32);column:create_time" json:"createTime"`
	UpdateTime  string `gorm:"type:varchar(32);column:update_time" json:"updateTime"`
}

// TableName 指定表名。
func (License) TableName() string { return "license_records" }
