package menu

// 请求 DTO。
//
// 字段名（json）是前端硬契约：md2card/src/api/System/menu.ts 直接依赖
// （新增 POST /system/add-menu、编辑 PUT /system/edit-menu、删除 DELETE /system/delete-menu?id=）。
//
// Status / IsShow 用指针接收，而不是 int8：
//   - 前端未传时保持数据库默认值（sys_menu.status / isShow 默认 1），
//     普通 int8 无法区分「没传」与「传了 0」；
//   - 同时避开 GORM「零值字段不参与写入」导致「改成 0」静默失效的问题。
type MenuForm struct {
	Id        int64  `json:"id"`        // 菜单ID：编辑必填；新增一律忽略（主键只能由数据库生成）
	ParentID  int64  `json:"parentId"`  // 父菜单ID，一级菜单为 0
	Component string `json:"component"` // 组件
	Name      string `json:"name"`      // 菜单名称（必填）
	URL       string `json:"url"`       // 菜单URL
	Perms     string `json:"perms"`     // 权限标识
	Type      string `json:"type"`      // 类型 C:目录 M:菜单 B:按钮
	Icon      string `json:"icon"`      // 菜单图标
	OrderNum  int    `json:"orderNum"`  // 排序
	Status    *int8  `json:"status"`    // 状态(0:禁用,1:启用)
	IsShow    *int8  `json:"isShow"`    // 是否显示(0:不显示,1:显示)
	Remark    string `json:"remark"`    // 备注
}
