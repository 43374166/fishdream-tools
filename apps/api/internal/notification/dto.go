package notification

// PublishInput 业务侧投递通知的入参（由 website / order / license 等领域调用）。
type PublishInput struct {
	Title       string
	Content     string
	Type        string
	Level       string
	BizType     string
	BizID       string
	Link        string
	PublisherID int64
	Publisher   string
}

// ListQuery 通知列表查询条件（当前登录用户视角）。
type ListQuery struct {
	PageNum  int
	PageSize int
	Type     string
	// IsRead 为 nil 表示不过滤；0 未读；1 已读
	IsRead  *int
	Keyword string
}

// Item 列表项：通知本体 + 当前用户的已读状态。
type Item struct {
	Notification
	IsRead int8 `json:"isRead"`
}

// ListResult 分页结果，字段名与前端 useTable 契约一致（rows / total）。
type ListResult struct {
	Rows  []Item `json:"rows"`
	Total int64  `json:"total"`
}

// CreateRequest 后台手动发布通知的请求体。
type CreateRequest struct {
	Title   string `json:"title"`
	Content string `json:"content"`
	Type    string `json:"type"`
	Level   string `json:"level"`
	Link    string `json:"link"`
}

// IDsRequest 批量操作（已读 / 隐藏 / 删除）的请求体。
type IDsRequest struct {
	IDs []int64 `json:"ids"`
}
