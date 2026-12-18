package ad

// ListQuery 后台分页查询条件（已由 handler 规范化分页参数）。
type ListQuery struct {
	PageNum  int
	PageSize int
	Keyword  string // 模糊匹配 标题 / 图片地址 / 跳转地址
	Position string // 空 = 全部广告位
	Status   *int   // nil = 全部
}

// ListResult 后台列表查询结果。
type ListResult struct {
	Rows  []Ad
	Total int64
}

// SaveParams 新增 / 修改广告的入参（字段名即前端契约）。
//
// 时间字段用「可空 + 显式清空」的写法：空字符串表示清空该字段（不限定投放时间）。
type SaveParams struct {
	Title     string `json:"title"`
	ImageURL  string `json:"imageUrl"`
	LinkURL   string `json:"linkUrl"`
	Position  string `json:"position"`
	Sort      int    `json:"sort"`
	Status    int    `json:"status"`
	StartTime string `json:"startTime"`
	EndTime   string `json:"endTime"`
	Remark    string `json:"remark"`
}

// StatusParams 单独切换启用状态。
type StatusParams struct {
	Status int `json:"status"`
}

// PublicListParams 公开接口的查询参数（客户端 / 官网读取）。
type PublicListParams struct {
	Position string
	Limit    int
}
