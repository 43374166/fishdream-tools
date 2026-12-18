package models

type DictType struct {
	Id       int    `json:"id" gorm:"column:id"`
	DictName string `json:"dictName" gorm:"column:dictName"`
	DictType string `json:"dictType" gorm:"column:dictType"`
	Remark   string `json:"remark" gorm:"column:remark"`
}

type DictData struct {
	Id         int    `json:"id" gorm:"column:id"`
	DictTypeId int    `json:"dictTypeId" gorm:"column:dictTypeId"`
	DictLabel  string `json:"dictLabel" gorm:"column:dictLabel"`
	DictValue  string `json:"dictValue" gorm:"column:dictValue"`
	DictSort   int    `json:"dictSort" gorm:"column:dictSort"`
	IsDefault  string `json:"isDefault" gorm:"column:isDefault"`
	CssClass   string `json:"cssClass" gorm:"column:cssClass"`
	ListClass  string `json:"listClass" gorm:"column:listClass"`
	Remark     string `json:"remark" gorm:"column:remark"`
}

// Dept 部门模型
type Dept struct {
	DeptID     int64  `gorm:"column:dept_id;primaryKey;autoIncrement" json:"deptId"` // 部门ID
	ParentID   int64  `gorm:"column:parent_id" json:"parentId"`                      // 父部门ID
	DeptName   string `gorm:"column:dept_name;size:100;not null" json:"deptName"`    // 部门名称
	DeptCode   string `gorm:"column:dept_code;size:50" json:"deptCode"`              // 部门编码
	OrderNum   int    `gorm:"column:order_num;default:0" json:"orderNum"`            // 显示顺序
	Leader     string `gorm:"column:leader;size:50" json:"leader"`                   // 负责人
	Phone      string `gorm:"column:phone;size:20" json:"phone"`                     // 联系电话
	Email      string `gorm:"column:email;size:50" json:"email"`                     // 邮箱
	Status     string `gorm:"column:status;default:0" json:"status"`                 // 状态(0正常 1停用)
	DelFlag    string `gorm:"column:del_flag;default:0" json:"delFlag"`              // 删除标志(0存在 1删除)
	CreateBy   string `gorm:"column:create_by;size:64" json:"createBy"`              // 创建者
	CreateTime string `gorm:"column:create_time" json:"createTime"`                  // 创建时间
	UpdateBy   string `gorm:"column:update_by;size:64" json:"updateBy"`              // 更新者
	UpdateTime string `gorm:"column:update_time" json:"updateTime"`                  // 更新时间
	Remark     string `gorm:"column:remark;size:500" json:"remark"`                  // 备注
}

// TableName 指定表名
func (Dept) TableName() string {
	return "sys_dept"
}

// Role 角色模型
type Role struct {
	RoleID     int64  `gorm:"column:role_id;primaryKey;autoIncrement" json:"roleId"` // 角色ID
	RoleName   string `gorm:"column:role_name;size:100;not null" json:"roleName"`    // 角色名称
	RoleKey    string `gorm:"column:role_key;size:100;not null" json:"roleKey"`      // 角色权限字符串
	RoleSort   int    `gorm:"column:role_sort;default:0" json:"roleSort"`            // 显示顺序
	DataScope  string `gorm:"column:data_scope;default:1" json:"dataScope"`          // 数据范围
	Status     string `gorm:"column:status;default:0" json:"status"`                 // 状态(0正常 1停用)
	DelFlag    string `gorm:"column:del_flag;default:0" json:"delFlag"`              // 删除标志(0存在 1删除)
	CreateBy   string `gorm:"column:create_by;size:64" json:"createBy"`              // 创建者
	UpdateBy   string `gorm:"column:update_by;size:64" json:"updateBy"`              // 更新者
	CreateTime string `gorm:"column:create_time;" json:"createTime"`                 // 创建时间
	UpdateTime string `gorm:"column:update_time;" json:"updateTime"`                 // 更新时间
	Remark     string `gorm:"column:remark;size:500" json:"remark"`                  // 备注
}

// TableName 指定表名
func (Role) TableName() string {
	return "sys_role"
}

// UserRole 用户角色关联模型
type UserRole struct {
	UserID int64 `gorm:"column:user_id;primaryKey" json:"userId"` // 用户ID
	RoleID int64 `gorm:"column:role_id;primaryKey" json:"roleId"` // 角色ID
}

// TableName 指定表名
func (UserRole) TableName() string {
	return "sys_user_role"
}

// Menu 菜单模型
//
// ⚠️ createTime / updateTime 不能加 autoCreateTime / autoUpdateTime：
// 它们是 string 字段，GORM 会把 time.Time 直接塞进来并报
// 「failed to set value time.Time to field CreateTime」。
// （当前写入路径 menu.Repository.Create 用 map 且显式写入这两个列，故未暴露。）
type Menu struct {
	Id         int64  `gorm:"column:id;primaryKey;autoIncrement" json:"id"`       // 菜单ID
	ParentID   int64  `gorm:"column:parentId" json:"parentId"`                    // 父菜单ID
	Component  string `gorm:"column:component;size:50;not null" json:"component"` // 组件
	Name       string `gorm:"column:name;size:50;not null" json:"name"`           // 菜单名称
	URL        string `gorm:"column:url;size:200" json:"url"`                     // 菜单URL
	Perms      string `gorm:"column:perms;size:500" json:"perms"`                 // 权限标识
	Type       string `gorm:"column:type;default:0" json:"type"`                  // 类型 C:目录 M:菜单 B:按钮
	Icon       string `gorm:"column:icon;size:50" json:"icon"`                    // 菜单图标
	OrderNum   int    `gorm:"column:orderNum;default:0" json:"orderNum"`          // 排序
	Status     int8   `gorm:"column:status;default:1" json:"status"`              // 状态(0:禁用,1:启用)
	IsShow     int8   `gorm:"column:isShow;default:1" json:"isShow"`              // 状态(0:不显示,1:显示)
	CreateTime string `gorm:"column:createTime" json:"createTime"`                // 创建时间
	UpdateTime string `gorm:"column:updateTime" json:"updateTime"`                // 更新时间
	Remark     string `gorm:"column:remark;size:500" json:"remark"`               // 备注
}

// TableName 指定表名
func (Menu) TableName() string {
	return "sys_menu"
}

// RoleMenu 角色菜单关联模型
type RoleMenu struct {
	ID     int64 `gorm:"primaryKey;autoIncrement" json:"id"`
	RoleID int64 `gorm:"column:role_id" json:"roleId"`
	MenuID int64 `gorm:"column:menu_id" json:"menuId"`
}

// TableName 指定表名
func (RoleMenu) TableName() string {
	return "sys_role_menu"
}
