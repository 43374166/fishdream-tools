// Package menu 实现菜单（sys_menu）与路由树领域：菜单树构建、增删改与用户路由。
//
// 分层约定（与 internal/order、internal/file、internal/user 保持一致）：
//
//	handler    —— 只做参数解析、鉴权上下文读取与响应封装，不出现 SQL
//	service    —— 业务规则（树构建、环校验、级联删除范围），不依赖 gin
//	repository —— 全部 SQL（含事务），返回领域行对象
//	dto        —— 请求结构，字段名即前端契约（md2card/src/api/System/menu.ts）
//
// 本包**不修改** controllers/system.go 的行为，只把同一套流程按层重组，
// 供 routes 层逐步替换。
package menu

import "FishDreamGo/internal/models"

// MenuTreeNode 菜单树节点：菜单行 + 子节点。
//
// Children 保留 omitempty，与历史实现一致：叶子节点不输出 children，
// 前端（md2card）据此判断菜单是否可展开。
type MenuTreeNode struct {
	models.Menu
	Children []*MenuTreeNode `json:"children,omitempty"`
}
