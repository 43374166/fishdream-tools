// Package operationlog 实现后台操作日志：记录谁在什么时候改了什么。
//
// 记录方式：Gin 中间件挂在鉴权之后，只捕获写操作（POST/PUT/PATCH/DELETE），
// 处理器执行完后异步落库（有缓冲队列 + 丢弃策略），绝不阻塞接口响应。
//
// 安全约定：
//   - 请求体只保留前 4KB，且对 password/token/secret 等字段做掩码；
//   - multipart/form-data（文件上传）不记录请求体，避免把文件内容写进日志；
//   - 查询只读接口不记录，避免日志表被 GET 请求淹没。
package operationlog

// Log 操作日志（表 sys_operation_log）。
type Log struct {
	ID          int64  `gorm:"column:id;primaryKey;autoIncrement" json:"id"`
	UserID      int64  `gorm:"column:user_id;type:bigint;not null;default:0;index" json:"userId"`
	Username    string `gorm:"column:username;type:varchar(64);not null;default:'';index" json:"username"`
	Module      string `gorm:"column:module;type:varchar(32);not null;default:'';index" json:"module"`
	Action      string `gorm:"column:action;type:varchar(32);not null;default:'';index" json:"action"`
	Method      string `gorm:"column:method;type:varchar(10);not null;default:''" json:"method"`
	Path        string `gorm:"column:path;type:varchar(255);not null;default:''" json:"path"`
	Query       string `gorm:"column:query;type:varchar(500);not null;default:''" json:"query"`
	IP          string `gorm:"column:ip;type:varchar(64);not null;default:''" json:"ip"`
	UserAgent   string `gorm:"column:user_agent;type:varchar(255);not null;default:''" json:"userAgent"`
	Status      int8   `gorm:"column:status;type:tinyint;not null;default:1;index" json:"status"`
	HTTPStatus  int    `gorm:"column:http_status;type:int;not null;default:200" json:"httpStatus"`
	DurationMs  int64  `gorm:"column:duration_ms;type:bigint;not null;default:0" json:"durationMs"`
	RequestBody string `gorm:"column:request_body;type:text" json:"requestBody"`
	ErrorMsg    string `gorm:"column:error_msg;type:varchar(500);not null;default:''" json:"errorMsg"`
	CreateTime  string `gorm:"column:create_time;type:varchar(32);not null;default:'';index" json:"createTime"`
}

// TableName 指定表名。
func (Log) TableName() string { return "sys_operation_log" }

// TimeLayout 统一的时间字符串格式。
const TimeLayout = "2006-01-02 15:04:05"

// 操作结果：与字典 sys_oper_result / common_status 的取值保持一致。
const (
	StatusFail    int8 = 0
	StatusSuccess int8 = 1
)
