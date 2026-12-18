// Package ad 实现广告位领域：后台维护的轮播广告，客户端与官网匿名读取。
//
// 分层约定（与 internal/website、internal/license 保持一致）：
//
//	handler    —— 只做参数解析与响应封装，不出现 SQL
//	service    —— 入参校验与编排，不依赖 gin
//	repository —— 全部 SQL，返回领域对象
//
// 与其它领域的差异：本领域有一个**公开、无需登录**的读接口 GET /ad/list
// （与 POST /website/contact 同级），注册在鉴权中间件之外；
// 后台管理接口 /ad/manage/* 则要求 ad:manage:* 权限。
package ad

// Ad 一条广告（表 ads）。
//
// 时间字段沿用全项目约定：用 varchar 存 "2006-01-02 15:04:05" 字符串，
// 避免前后端时区解析差异。StartTime / EndTime 为空表示「不限定投放时间」。
type Ad struct {
	ID         *uint  `gorm:"primaryKey;type:int;column:id" json:"id"`
	Title      string `gorm:"type:varchar(128);column:title;not null;default:''" json:"title"`                      // 标题（客户端横幅上展示）
	ImageURL   string `gorm:"type:varchar(512);column:image_url;not null" json:"imageUrl"`                          // 图片地址（OBS / CDN 绝对地址，或本站相对路径）
	LinkURL    string `gorm:"type:varchar(512);column:link_url;not null;default:''" json:"linkUrl"`                 // 点击跳转地址（空 = 不可点击）
	Position   string `gorm:"type:varchar(64);column:position;not null;default:'app_banner';index" json:"position"` // 广告位标识，见 PositionOptions
	Sort       int    `gorm:"type:int;column:sort;not null;default:0" json:"sort"`                                  // 同广告位内的排序（小的在前）
	Status     int    `gorm:"type:tinyint;column:status;not null;default:1;index" json:"status"`                    // 1=启用 0=停用
	StartTime  string `gorm:"type:varchar(32);column:start_time;not null;default:''" json:"startTime"`              // 投放开始时间（空=立即生效）
	EndTime    string `gorm:"type:varchar(32);column:end_time;not null;default:''" json:"endTime"`                  // 投放结束时间（空=长期有效）
	Remark     string `gorm:"type:varchar(255);column:remark;not null;default:''" json:"remark"`                    // 备注
	CreateTime string `gorm:"type:varchar(32);column:create_time;not null;default:'';index" json:"createTime"`
	UpdateTime string `gorm:"type:varchar(32);column:update_time;not null;default:''" json:"updateTime"`
}

// TableName 指定表名。
func (Ad) TableName() string { return "ads" }

// TimeLayout 统一的时间字符串格式（create_time / update_time / 投放时间）。
const TimeLayout = "2006-01-02 15:04:05"

// 启用状态：数值是前端契约（md2card 的广告管理页按这两个值渲染标签）。
const (
	// StatusDisabled 停用（客户端不展示）
	StatusDisabled = 0
	// StatusEnabled 启用
	StatusEnabled = 1
)

// StatusText 返回状态的可读文案。
func StatusText(status int) string {
	if status == StatusEnabled {
		return "启用"
	}
	return "停用"
}

// IsValidStatus 判断状态值是否在白名单内。
func IsValidStatus(status int) bool {
	return status == StatusEnabled || status == StatusDisabled
}

// 广告位标识。
const (
	// PositionAppBanner 文件找回客户端的顶栏轮播位（桌面端 file-recovery 读取）。
	PositionAppBanner = "app_banner"
	// PositionWebHome 官网首页横幅位（留给官网使用）。
	PositionWebHome = "web_home"
)

// PositionOption 广告位的可选值（后台下拉框与后端校验共用同一份白名单）。
type PositionOption struct {
	// Value 存库的值
	Value string `json:"value"`
	// Label 后台展示的文案
	Label string `json:"label"`
}

// PositionOptions 全部合法广告位。
var PositionOptions = []PositionOption{
	{Value: PositionAppBanner, Label: "文件找回客户端（顶栏轮播）"},
	{Value: PositionWebHome, Label: "官网首页（横幅）"},
}

// IsValidPosition 判断广告位是否在白名单内。
func IsValidPosition(position string) bool {
	for _, option := range PositionOptions {
		if option.Value == position {
			return true
		}
	}
	return false
}

// PositionLabel 返回广告位的可读文案（未知值原样返回）。
func PositionLabel(position string) string {
	for _, option := range PositionOptions {
		if option.Value == position {
			return option.Label
		}
	}
	return position
}
