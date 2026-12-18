package operationlog

// ListQuery 操作日志查询条件。
type ListQuery struct {
	PageNum  int
	PageSize int
	// Keyword 模糊匹配用户名 / 请求路径
	Keyword string
	// Username 精确匹配用户名
	Username string
	// Module / Action 精确匹配（取值来自字典 sys_oper_module / sys_oper_action）
	Module string
	Action string
	// Status 为 nil 表示不过滤；0 失败；1 成功
	Status *int8
	// StartTime / EndTime 形如 "2026-10-01" 或 "2026-10-01 12:00:00"
	StartTime string
	EndTime   string
}

// ListResult 分页结果，字段名与前端 useTable 契约一致（rows / total）。
type ListResult struct {
	Rows  []Log `json:"rows"`
	Total int64 `json:"total"`
}

// IDsRequest 批量删除的请求体。
type IDsRequest struct {
	IDs []int64 `json:"ids"`
}
