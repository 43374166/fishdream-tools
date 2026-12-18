package models

// LicensePayload 激活码负载：字段顺序即 JSON 序列化顺序，签名与验签必须字节一致
type LicensePayload struct {
	V       int    `json:"v"`                 // 固定 1
	Buyer   string `json:"buyer"`             // 买家编号（必填）
	Name    string `json:"name,omitempty"`    // 买家名称
	Machine string `json:"machine,omitempty"` // 机器码，16 位小写十六进制
	Issued  string `json:"issued"`            // 签发日期 YYYY-MM-DD
	Expires string `json:"expires,omitempty"` // 到期日期 YYYY-MM-DD，空 = 永久
}
