// Package website 实现反馈意见领域：工具内反馈提交、官网联系表单与后台跟进管理。
//
// 分层约定（与 internal/license、internal/order 保持一致）：
//
//	handler    —— 只做参数解析与响应封装，不出现 SQL
//	service    —— 入参校验、限频兜底与编排，不依赖 gin
//	repository —— 全部 SQL，返回领域对象
//
// 与其它领域的差异：本领域有一个**公开、无需登录**的写接口（POST /website/contact），
// 因此校验与防滥用（蜜罐字段、同 IP 频次）全部放在 service 层，handler 不重复实现。
package website

// Message 反馈意见 / 官网联系提交记录（表 website_messages）。
//
// 时间字段沿用全项目约定：用 varchar 存 "2006-01-02 15:04:05" 字符串，
// 与 license_records / orders 保持一致，避免前后端时区解析差异。
type Message struct {
	ID          *uint  `gorm:"primaryKey;type:int;column:id" json:"id"`
	UserID      int64  `gorm:"column:user_id;not null;default:0;index" json:"userId"`                        // 提交用户 ID（官网匿名留言为 0）
	Username    string `gorm:"type:varchar(64);column:username;not null;default:'';index" json:"username"`   // 提交用户名
	Name        string `gorm:"type:varchar(64);column:name;not null;default:''" json:"name"`                 // 联系人姓名
	Phone       string `gorm:"type:varchar(32);column:phone;not null;default:'';index" json:"phone"`         // 联系电话
	Contact     string `gorm:"type:varchar(128);column:contact;not null;default:''" json:"contact"`          // 反馈联系方式（邮箱 / QQ / 手机号）
	Company     string `gorm:"type:varchar(128);column:company;not null;default:''" json:"company"`          // 公司名称（可选）
	DemandTypes string `gorm:"type:varchar(255);column:demand_types;not null;default:''" json:"demandTypes"` // 需求类型，逗号分隔，如 "Web,小程序"
	Message     string `gorm:"type:text;column:message;not null" json:"message"`                             // 反馈内容 / 需求描述
	Source      string `gorm:"type:varchar(64);column:source;not null;default:'官网'" json:"source"`           // 来源（鱼梦工具 / 官网等）
	PageURL     string `gorm:"type:varchar(512);column:page_url;not null;default:''" json:"pageUrl"`         // 提交页面地址
	IP          string `gorm:"type:varchar(64);column:ip;not null;default:''" json:"ip"`                     // 提交来源 IP
	UserAgent   string `gorm:"type:varchar(255);column:user_agent;not null;default:''" json:"userAgent"`     // 浏览器 UA
	Status      int    `gorm:"type:tinyint;column:status;not null;default:0;index" json:"status"`            // 0=待处理 1=已处理 2=已关闭
	Remark      string `gorm:"type:varchar(255);column:remark;not null;default:''" json:"remark"`            // 处理备注
	CreateTime  string `gorm:"type:varchar(32);column:create_time;not null;default:'';index" json:"createTime"`
	UpdateTime  string `gorm:"type:varchar(32);column:update_time;not null;default:''" json:"updateTime"`
}

// TableName 指定表名。
func (Message) TableName() string { return "website_messages" }

// TimeLayout 统一的时间字符串格式（数据库 create_time / update_time）。
const TimeLayout = "2006-01-02 15:04:05"

// 处理状态：数值是前端契约（md2card 的官网留言页按这三个值渲染标签）。
const (
	// StatusPending 待处理（新提交的默认状态）
	StatusPending = 0
	// StatusContacted 已处理
	StatusContacted = 1
	// StatusClosed 已关闭（无效 / 已成交等）
	StatusClosed = 2
)

// StatusText 返回状态的可读文案。
func StatusText(status int) string {
	switch status {
	case StatusPending:
		return "待处理"
	case StatusContacted:
		return "已处理"
	case StatusClosed:
		return "已关闭"
	default:
		return "未知"
	}
}

// IsValidStatus 判断状态值是否在白名单内。
func IsValidStatus(status int) bool {
	return status == StatusPending || status == StatusContacted || status == StatusClosed
}
