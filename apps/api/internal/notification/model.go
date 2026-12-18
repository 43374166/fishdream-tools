// Package notification 实现站内消息通知领域。
//
// 分层约定（与 internal/website、internal/dict 保持一致）：
//
//	handler    —— 只做参数解析与响应封装，不出现 SQL
//	service    —— 入参校验、默认值与编排，不依赖 gin
//	repository —— 全部 SQL
//
// 数据模型是「广播 + 每人状态」：
//   - sys_notification      通知本体（标题 / 内容 / 类型 / 级别 / 跳转链接）
//   - sys_notification_read 每个用户各自的已读、隐藏状态（复合主键）
//
// 这样同一类事件只需要写一条通知，不会因为用户数量膨胀成 N 行。
package notification

// Notification 通知本体（表 sys_notification）。
//
// 时间沿用全项目约定：用 varchar 存 "2006-01-02 15:04:05" 字符串，
// 避免 MySQL DATETIME 与前端时区解析不一致。
type Notification struct {
	ID          int64  `gorm:"column:id;primaryKey;autoIncrement" json:"id"`
	Title       string `gorm:"column:title;type:varchar(200);not null" json:"title"`
	Content     string `gorm:"column:content;type:varchar(1000);not null;default:''" json:"content"`
	Type        string `gorm:"column:type;type:varchar(32);not null;default:'system';index" json:"type"`
	Level       string `gorm:"column:level;type:varchar(16);not null;default:'info'" json:"level"`
	BizType     string `gorm:"column:biz_type;type:varchar(32);not null;default:''" json:"bizType"`
	BizID       string `gorm:"column:biz_id;type:varchar(64);not null;default:''" json:"bizId"`
	Link        string `gorm:"column:link;type:varchar(255);not null;default:''" json:"link"`
	PublisherID int64  `gorm:"column:publisher_id;type:bigint;not null;default:0" json:"publisherId"`
	Publisher   string `gorm:"column:publisher;type:varchar(64);not null;default:''" json:"publisher"`
	CreateTime  string `gorm:"column:create_time;type:varchar(32);not null;default:'';index" json:"createTime"`
}

// TableName 指定表名。
func (Notification) TableName() string { return "sys_notification" }

// State 单个用户对某条通知的已读 / 隐藏状态（表 sys_notification_read）。
type State struct {
	NotificationID int64  `gorm:"column:notification_id;primaryKey" json:"notificationId"`
	UserID         int64  `gorm:"column:user_id;primaryKey" json:"userId"`
	IsRead         int8   `gorm:"column:is_read;type:tinyint;not null;default:0" json:"isRead"`
	IsHidden       int8   `gorm:"column:is_hidden;type:tinyint;not null;default:0" json:"isHidden"`
	ReadTime       string `gorm:"column:read_time;type:varchar(32);not null;default:''" json:"readTime"`
	UpdateTime     string `gorm:"column:update_time;type:varchar(32);not null;default:''" json:"updateTime"`
}

// TableName 指定表名。
func (State) TableName() string { return "sys_notification_read" }

// TimeLayout 统一的时间字符串格式。
const TimeLayout = "2006-01-02 15:04:05"

// 通知类型：取值写入 sys_notification.type，展示文案由字典 sys_notice_type 提供。
const (
	TypeSystem   = "system"   // 系统
	TypeWebsite  = "website"  // 反馈意见 / 官网留言（保留旧值兼容历史数据）
	TypeOrder    = "order"    // 工厂订单
	TypeSecurity = "security" // 安全提醒
)

// 通知级别：取值写入 sys_notification.level，展示由字典 sys_notice_level 提供。
const (
	LevelInfo    = "info"
	LevelSuccess = "success"
	LevelWarning = "warning"
	LevelDanger  = "danger"
)
