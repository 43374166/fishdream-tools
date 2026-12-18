// Package dict 实现数据字典领域：字典类型（sys_dict_type）与字典数据（sys_dict_data）。
//
// 分层约定（与 internal/order、internal/menu 保持一致）：
//
//	handler    —— 只做参数解析与响应封装，不出现 SQL
//	service    —— 业务规则（必填校验、影响行数判定、分页偏移），不依赖 gin
//	repository —— 全部 SQL（含事务），返回领域行对象
//	dto        —— 请求结构，字段名即前端契约（md2card/src/api/System/dict.ts）
//
// 本包**不修改** controllers/system.go 的行为，只把同一套流程按层重组，
// 供 routes 层逐步替换。
package dict

import "FishDreamGo/internal/models"

// 请求与响应 DTO。
//
// 字段名（json）是前端硬契约：md2card/src/api/System/dict.ts 直接依赖，
// 且前端在「编辑」与「删除」之间用的是**不同字段名**：
//   - 新增/编辑传 id；
//   - 删除字典类型传 dictId，删除字典数据传 dictDataId。
// 两个字段都必须接受，否则会退化成「删除 0 行」或者误删。

// DictTypeRequest 字典类型请求体（新增/编辑/删除共用）。
type DictTypeRequest struct {
	Id       int    `json:"id"`       // 主键（新增/编辑传这个；新增时忽略）
	DictId   int    `json:"dictId"`   // 主键别名（删除传这个）
	DictName string `json:"dictName"` // 字典名称
	DictType string `json:"dictType"` // 字典编码（库里有唯一键）
	Remark   string `json:"remark"`   // 备注
}

// PK 返回有效主键：优先 id，缺省时回落到 dictId。
func (r DictTypeRequest) PK() int {
	if r.Id > 0 {
		return r.Id
	}
	return r.DictId
}

// DictDataRequest 字典数据请求体（新增/编辑/删除共用）。
type DictDataRequest struct {
	Id         int    `json:"id"`         // 主键（新增/编辑传这个；新增时忽略）
	DictDataId int    `json:"dictDataId"` // 主键别名（删除传这个）
	DictTypeId int    `json:"dictTypeId"` // 所属字典类型ID
	DictLabel  string `json:"dictLabel"`  // 字典项标签
	DictValue  string `json:"dictValue"`  // 字典项值
	DictSort   int    `json:"dictSort"`   // 排序
	IsDefault  string `json:"isDefault"`  // 是否默认（Y是 N否）
	CssClass   string `json:"cssClass"`   // css 样式
	ListClass  string `json:"listClass"`  // 表格回显样式
	Remark     string `json:"remark"`     // 备注
}

// PK 返回有效主键：优先 id，缺省时回落到 dictDataId。
func (r DictDataRequest) PK() int {
	if r.Id > 0 {
		return r.Id
	}
	return r.DictDataId
}

// DictTypeListQuery 字典类型列表查询入参（handler 已解析分页与排序白名单）。
type DictTypeListQuery struct {
	PageNum   int
	PageSize  int
	Keyword   string // 名称/编码 OR 模糊搜索
	DictName  string // 字典名称模糊搜索
	DictType  string // 字典编码模糊搜索
	OrderBy   string // 已过白名单的列名
	SortOrder string // ASC / DESC
}

// DictDataListQuery 字典数据列表查询入参。
type DictDataListQuery struct {
	PageNum    int
	PageSize   int
	DictTypeID int    // 所属字典类型ID：0 也是有效条件，必须显式过滤
	DictLabel  string // 字典项标签模糊搜索
	OrderBy    string // 已过白名单的列名
	SortOrder  string // ASC / DESC
}

// DictTypeListResult 字典类型列表结果。
type DictTypeListResult struct {
	Rows  []models.DictType
	Total int64
}

// DictDataListResult 字典数据列表结果。
type DictDataListResult struct {
	Rows  []models.DictData
	Total int64
}
