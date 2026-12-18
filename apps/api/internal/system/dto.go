package system

import (
	"fmt"
	"strconv"
	"strings"
	"time"
)

// 本文件集中定义请求 DTO 与查询参数。
//
// 字段名（json）即前端契约：md2card/src/api/System/system.ts 与
// md2card/src/typings/api/system.d.ts 直接决定字段名与类型，重命名即破坏前端。

// Operator 当前操作者（由 handler 从鉴权中间件上下文取出）。
//
// Username 用于写入 create_by / update_by 审计列；
// 未启用 RBAC（上下文没有 principal）时可能为空串。
type Operator struct {
	UserID   int64
	Username string
}

// TimeLayout 全项目统一的时间字符串格式。
const TimeLayout = "2006-01-02 15:04:05"

// DateLayout 生日（sys_users_info.birthday 为 date 列）。
const DateLayout = "2006-01-02"

// FlexInt8 兼容 JSON 数字与数字字符串的 int8。
//
// 前端的 Select 组件把 value 当字符串提交（"0"/"1"），而 sys_users.status /
// gender 是数值列；直接声明 int8 会让整个请求在 ShouldBindJSON 阶段失败
// （旧接口正是如此），这里对两种编码都接受。空串表示「未提供」，不会覆盖原值。
type FlexInt8 int8

// UnmarshalJSON 实现 json.Unmarshaler：接受 1 与 "1" 两种写法。
func (f *FlexInt8) UnmarshalJSON(b []byte) error {
	raw := strings.TrimSpace(strings.Trim(string(b), `"`))
	if raw == "" || raw == "null" {
		*f = 0
		return nil
	}
	v, err := strconv.ParseInt(raw, 10, 8)
	if err != nil {
		return fmt.Errorf("取值必须是整数（收到 %s）", raw)
	}
	*f = FlexInt8(v)
	return nil
}

// Int8 返回底层数值。
func (f FlexInt8) Int8() int8 { return int8(f) }

// FlexInt64 兼容 JSON 数字与数字字符串的 int64（空串按「未提供」处理）。
//
// 前端在未选择角色时提交 roleId: ""，用 int64 绑定会 400；
// 这里把空串归一化为 0，由 service 按「未提供」处理。
type FlexInt64 int64

// UnmarshalJSON 实现 json.Unmarshaler：接受 2 与 "2" 两种写法，""/"null" 视为 0。
func (f *FlexInt64) UnmarshalJSON(b []byte) error {
	raw := strings.TrimSpace(strings.Trim(string(b), `"`))
	if raw == "" || raw == "null" {
		*f = 0
		return nil
	}
	v, err := strconv.ParseInt(raw, 10, 64)
	if err != nil {
		return fmt.Errorf("取值必须是整数（收到 %s）", raw)
	}
	*f = FlexInt64(v)
	return nil
}

// Int64 返回底层数值。
func (f FlexInt64) Int64() int64 { return int64(f) }

// ==================== 部门 ====================

// DeptListQuery 部门列表查询参数（GET /system/dept/list）。
type DeptListQuery struct {
	PageNum   int
	PageSize  int
	Keyword   string // 关键词：部门名称 / 部门编码
	DeptName  string
	DeptCode  string
	OrderBy   string // 已过白名单的列名
	SortOrder string // ASC / DESC
}

// DeptSaveRequest 部门新增/编辑入参（POST /system/dept/add、PUT /system/dept/edit）。
//
// 除主键外全部用指针：编辑时只写入请求里真正出现的字段，
// 漏传不会把库里的值覆盖成零值（旧实现直接用值类型 + Updates(&dept)，
// 既没有主键条件，也会清空未传字段）。
type DeptSaveRequest struct {
	DeptID   int64   `json:"deptId"`
	ID       int64   `json:"id"` // 前端统一读 id，兼容只传 id 的调用方
	ParentID *int64  `json:"parentId"`
	DeptName *string `json:"deptName"`
	DeptCode *string `json:"deptCode"`
	OrderNum *int    `json:"orderNum"`
	Leader   *string `json:"leader"`
	Phone    *string `json:"phone"`
	Email    *string `json:"email"`
	Status   *string `json:"status"`
	Remark   *string `json:"remark"`
}

// TargetID 返回请求指向的部门 ID：deptId 优先，缺省时回落到 id。
func (r DeptSaveRequest) TargetID() int64 {
	if r.DeptID > 0 {
		return r.DeptID
	}
	return r.ID
}

// Updates 返回 sys_dept 的列更新集合（只包含请求中出现的字段）。
func (r DeptSaveRequest) Updates() map[string]any {
	fields := make(map[string]any, 8)
	if r.ParentID != nil {
		fields["parent_id"] = *r.ParentID
	}
	if r.DeptName != nil {
		fields["dept_name"] = strings.TrimSpace(*r.DeptName)
	}
	if r.DeptCode != nil {
		fields["dept_code"] = strings.TrimSpace(*r.DeptCode)
	}
	if r.OrderNum != nil {
		fields["order_num"] = *r.OrderNum
	}
	if r.Leader != nil {
		fields["leader"] = strings.TrimSpace(*r.Leader)
	}
	if r.Phone != nil {
		fields["phone"] = strings.TrimSpace(*r.Phone)
	}
	if r.Email != nil {
		fields["email"] = strings.TrimSpace(*r.Email)
	}
	if r.Status != nil {
		fields["status"] = strings.TrimSpace(*r.Status)
	}
	if r.Remark != nil {
		fields["remark"] = *r.Remark
	}
	return fields
}

// ==================== 角色 ====================

// RoleListQuery 角色列表查询参数（GET /system/role/list）。
type RoleListQuery struct {
	PageNum   int
	PageSize  int
	Keyword   string
	RoleName  string
	RoleKey   string
	OrderBy   string
	SortOrder string
}

// RoleSaveRequest 角色新增/编辑入参（POST /system/role/add、PUT /system/role/edit）。
//
// MenuIDs 是前端 Tree 选中的菜单 ID；新增/编辑都会在事务内整体替换
// sys_role_menu（服务端再补齐所有下级菜单）。
type RoleSaveRequest struct {
	RoleID    int64   `json:"roleId"`
	ID        int64   `json:"id"` // 前端统一读 id，兼容只传 id 的调用方
	RoleName  *string `json:"roleName"`
	RoleKey   *string `json:"roleKey"`
	RoleSort  *int    `json:"roleSort"`
	DataScope *string `json:"dataScope"`
	Status    *string `json:"status"`
	Remark    *string `json:"remark"`
	MenuIDs   []int64 `json:"menuIds"`
}

// TargetID 返回请求指向的角色 ID：roleId 优先，缺省时回落到 id。
func (r RoleSaveRequest) TargetID() int64 {
	if r.RoleID > 0 {
		return r.RoleID
	}
	return r.ID
}

// Updates 返回 sys_role 的列更新集合（只包含请求中出现的字段）。
func (r RoleSaveRequest) Updates() map[string]any {
	fields := make(map[string]any, 6)
	if r.RoleName != nil {
		fields["role_name"] = strings.TrimSpace(*r.RoleName)
	}
	if r.RoleKey != nil {
		fields["role_key"] = strings.TrimSpace(*r.RoleKey)
	}
	if r.RoleSort != nil {
		fields["role_sort"] = *r.RoleSort
	}
	if r.DataScope != nil {
		fields["data_scope"] = strings.TrimSpace(*r.DataScope)
	}
	if r.Status != nil {
		fields["status"] = strings.TrimSpace(*r.Status)
	}
	if r.Remark != nil {
		fields["remark"] = *r.Remark
	}
	return fields
}

// ==================== 系统用户 ====================

// UserListQuery 系统用户列表查询参数（GET /system/user/list）。
type UserListQuery struct {
	PageNum   int
	PageSize  int
	Keyword   string // 关键词：用户名 / 邮箱 / 手机号
	Username  string
	Nickname  string
	Email     string
	Phone     string
	Status    int // <0 表示不过滤
	OrderBy   string
	SortOrder string
}

// UserAddRequest 新增系统用户入参（POST /system/user/add）。
//
// 刻意不接受 status：sys_users.status 的语义是 1=启用 / 0=禁用，而前端表单的
// 选项标签是 0=正常 / 1=停用（相反），旧实现同样忽略该字段并固定为 1（启用）。
type UserAddRequest struct {
	Username  string    `json:"username"`
	Password  string    `json:"password"`
	Email     string    `json:"email"`
	Phone     string    `json:"phone"`
	Nickname  string    `json:"nickname"`
	Avatar    string    `json:"avatar"`
	Gender    *FlexInt8 `json:"gender"`
	Birthday  string    `json:"birthday"`
	Signature string    `json:"signature"`
	RoleID    int64     `json:"roleId"`
}

// UserEditRequest 编辑系统用户入参（PUT /system/user/edit）。
//
// 全部业务字段都用指针：只更新请求里真正出现的字段，
// 省略 username / status 不会把库里的值清空（这是本包与旧实现的关键差异）。
type UserEditRequest struct {
	ID     int64 `json:"id"`
	UserID int64 `json:"userId"` // 兼容只传 userId 的调用方

	Username *string    `json:"username"`
	Password *string    `json:"password"` // 非空才改密码；空串视为「不修改」
	Email    *string    `json:"email"`
	Phone    *string    `json:"phone"`
	Status   *FlexInt8  `json:"status"`
	RoleID   *FlexInt64 `json:"roleId"` // >0 表示替换角色；缺省/空串表示不动角色

	// 扩展信息（sys_users_info）
	Nickname  *string   `json:"nickname"`
	Avatar    *string   `json:"avatar"`
	Gender    *FlexInt8 `json:"gender"`
	Birthday  *string   `json:"birthday"`
	Signature *string   `json:"signature"`
}

// TargetID 返回请求指向的用户 ID：id 优先，缺省时回落到 userId。
func (r UserEditRequest) TargetID() int64 {
	if r.ID > 0 {
		return r.ID
	}
	return r.UserID
}

// RoleIDValue 返回请求中的角色 ID（未提供或空串时为 0）。
func (r UserEditRequest) RoleIDValue() int64 {
	if r.RoleID == nil {
		return 0
	}
	return r.RoleID.Int64()
}

// AccountUpdates 返回 sys_users 的列更新集合（只包含请求中出现的字段）。
//
// 密码不在这里处理：哈希由 service 完成（本函数保持纯函数，便于单测）。
func (r UserEditRequest) AccountUpdates() map[string]any {
	fields := make(map[string]any, 5)
	if r.Username != nil {
		fields["username"] = strings.TrimSpace(*r.Username)
	}
	if r.Email != nil {
		fields["email"] = strings.TrimSpace(*r.Email)
	}
	if r.Phone != nil {
		fields["phone"] = strings.TrimSpace(*r.Phone)
	}
	if r.Status != nil {
		fields["status"] = r.Status.Int8()
	}
	return fields
}

// ExtUpdates 返回 sys_users_info 的列更新集合；没有任何扩展字段时返回 nil。
//
// 生日为空表示清空（写入 NULL，因为 date 列不接受空串）。
func (r UserEditRequest) ExtUpdates() (map[string]any, error) {
	fields := make(map[string]any, 5)
	if r.Nickname != nil {
		fields["nickname"] = strings.TrimSpace(*r.Nickname)
	}
	if r.Avatar != nil {
		fields["avatar"] = strings.TrimSpace(*r.Avatar)
	}
	if r.Gender != nil {
		fields["gender"] = r.Gender.Int8()
	}
	if r.Birthday != nil {
		birthday, err := normalizeBirthday(*r.Birthday)
		if err != nil {
			return nil, err
		}
		fields["birthday"] = birthday // 空值 -> nil(NULL)
	}
	if r.Signature != nil {
		fields["signature"] = *r.Signature
	}
	if len(fields) == 0 {
		return nil, nil
	}
	return fields, nil
}

// UserPasswordRequest 管理员重置他人密码入参（PUT /system/user/change-password）。
//
// 前端提交 {"id":..,"newPassword":".."}。
type UserPasswordRequest struct {
	ID          int64  `json:"id"`
	UserID      int64  `json:"userId"` // 兼容只传 userId 的调用方
	NewPassword string `json:"newPassword"`
}

// TargetID 返回请求指向的用户 ID。
func (r UserPasswordRequest) TargetID() int64 {
	if r.ID > 0 {
		return r.ID
	}
	return r.UserID
}

// UserRolesAssignRequest 分配用户角色入参（POST /system/user/roles/assign）。
//
// 同时接受 roleIds（数组，旧接口契约）与 roleId（单个，前端实际发送的字段）。
type UserRolesAssignRequest struct {
	UserID  int64   `json:"userId"`
	RoleIDs []int64 `json:"roleIds"`
	RoleID  int64   `json:"roleId"`
}

// NormalizedRoleIDs 归一化角色 ID：去重、去除非正数；roleIds 为空时回落到 roleId。
func (r UserRolesAssignRequest) NormalizedRoleIDs() []int64 {
	source := r.RoleIDs
	if len(source) == 0 && r.RoleID > 0 {
		source = []int64{r.RoleID}
	}
	seen := make(map[int64]struct{}, len(source))
	out := make([]int64, 0, len(source))
	for _, id := range source {
		if id <= 0 {
			continue
		}
		if _, ok := seen[id]; ok {
			continue
		}
		seen[id] = struct{}{}
		out = append(out, id)
	}
	return out
}

// normalizeBirthday 归一化生日：空串（或零值）表示清空 -> nil。
func normalizeBirthday(raw string) (any, error) {
	s := strings.TrimSpace(raw)
	if s == "" || isZeroTime(s) {
		return nil, nil
	}
	// 兼容 "2001-05-06 00:00:00" / "2001-05-06T00:00:00Z" 这类带时间的入参
	if len(s) >= 10 {
		s = s[:10]
	}
	if _, err := time.ParseInLocation(DateLayout, s, time.Local); err != nil {
		return nil, badRequest("生日格式不正确（应为 YYYY-MM-DD）")
	}
	return s, nil
}

// isZeroTime 判断 MySQL 零值日期的文本形式。
func isZeroTime(s string) bool {
	return strings.HasPrefix(s, "0000-00-00") || strings.HasPrefix(s, "0001-01-01")
}
