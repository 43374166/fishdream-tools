package system

import (
	"errors"
	"log/slog"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

// Handler 系统管理 HTTP 层：只做参数解析、鉴权上下文读取与响应封装。
//
// 鉴权由路由组上的中间件统一负责（/system 下这些接口只有超级管理员可用，
// 由 routes 层的 middleware.RequireSuperAdmin() 保证）；业务失败统一
// HTTP 200 + 业务码 + msg，列表返回顶层 rows/total，单对象与数组一律放在 data。
type Handler struct {
	svc *Service
}

// NewHandler 创建系统管理 HTTP 处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// 排序字段白名单：orderByColumn 请求参数直接进 ORDER BY 会造成列名注入，
// 因此只能映射为这里固定的列名（未命中时回落到各列表的默认排序）。
var (
	// allowedDeptOrderColumns 部门列表排序白名单。
	allowedDeptOrderColumns = map[string]string{
		"id":         "dept_id",
		"deptId":     "dept_id",
		"parentId":   "parent_id",
		"deptName":   "dept_name",
		"deptCode":   "dept_code",
		"orderNum":   "order_num",
		"status":     "status",
		"createTime": "create_time",
		"updateTime": "update_time",
	}
	// allowedRoleOrderColumns 角色列表排序白名单。
	allowedRoleOrderColumns = map[string]string{
		"id":         "role_id",
		"roleId":     "role_id",
		"roleName":   "role_name",
		"roleKey":    "role_key",
		"roleSort":   "role_sort",
		"status":     "status",
		"createTime": "create_time",
		"updateTime": "update_time",
	}
	// allowedUserOrderColumns 用户列表排序白名单（sys_users 的时间列是 camelCase）。
	allowedUserOrderColumns = map[string]string{
		"id":            "id",
		"userId":        "id",
		"username":      "username",
		"email":         "email",
		"phone":         "phone",
		"status":        "status",
		"lastLoginTime": "lastLoginTime",
		"createdAt":     "createdAt",
		"updatedAt":     "updatedAt",
	}
)

// ==================== 部门 ====================

// ListDepts 部门列表
// @Summary 获取部门列表
// @Tags 部门管理
// @Router /system/dept/list [get]
func (h *Handler) ListDepts(c *gin.Context) {
	page := httpx.ParsePage(c, 10, 100)
	orderBy, sortOrder := resolveOrder(c, allowedDeptOrderColumns, "dept_id")

	rows, total, err := h.svc.ListDepts(c.Request.Context(), DeptListQuery{
		PageNum:   page.PageNum,
		PageSize:  page.PageSize,
		Keyword:   c.Query("keyword"),
		DeptName:  c.Query("deptName"),
		DeptCode:  c.Query("deptCode"),
		OrderBy:   orderBy,
		SortOrder: sortOrder,
	})
	if err != nil {
		h.writeErr(c, err, "部门不存在", "查询部门列表失败")
		return
	}
	httpx.Page(c, rows, total)
}

// DeptTree 部门树（数组放在 data）
// @Summary 获取部门树形结构
// @Tags 部门管理
// @Router /system/dept/tree [get]
func (h *Handler) DeptTree(c *gin.Context) {
	tree, err := h.svc.DeptTree(c.Request.Context())
	if err != nil {
		h.writeErr(c, err, "部门不存在", "查询部门树失败")
		return
	}
	httpx.OKMsg(c, "获取部门树成功", tree)
}

// AddDept 新增部门
// @Router /system/dept/add [post]
func (h *Handler) AddDept(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	var req DeptSaveRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}
	dept, err := h.svc.AddDept(c.Request.Context(), req, op)
	if err != nil {
		h.writeErr(c, err, "部门不存在", "部门添加失败")
		return
	}
	httpx.OKMsg(c, "部门添加成功", dept)
}

// EditDept 编辑部门
// @Router /system/dept/edit [put]
func (h *Handler) EditDept(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	var req DeptSaveRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}
	if err := h.svc.EditDept(c.Request.Context(), req, op); err != nil {
		h.writeErr(c, err, "部门不存在", "部门编辑失败")
		return
	}
	httpx.OKMsg(c, "部门编辑成功", nil)
}

// DeleteDept 删除部门（逻辑删除）
// @Router /system/dept/delete/{deptId} [delete]
func (h *Handler) DeleteDept(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	deptID, ok := idParam(c, "deptId", "部门ID")
	if !ok {
		return
	}
	if err := h.svc.DeleteDept(c.Request.Context(), deptID, op); err != nil {
		h.writeErr(c, err, "部门不存在", "删除部门失败")
		return
	}
	httpx.OKMsg(c, "部门删除成功", nil)
}

// ==================== 角色 ====================

// ListRoles 角色列表
// @Summary 获取角色列表
// @Tags 角色管理
// @Router /system/role/list [get]
func (h *Handler) ListRoles(c *gin.Context) {
	page := httpx.ParsePage(c, 10, 100)
	orderBy, sortOrder := resolveOrder(c, allowedRoleOrderColumns, "role_id")

	rows, total, err := h.svc.ListRoles(c.Request.Context(), RoleListQuery{
		PageNum:   page.PageNum,
		PageSize:  page.PageSize,
		Keyword:   c.Query("keyword"),
		RoleName:  c.Query("roleName"),
		RoleKey:   c.Query("roleKey"),
		OrderBy:   orderBy,
		SortOrder: sortOrder,
	})
	if err != nil {
		h.writeErr(c, err, "角色不存在", "查询角色列表失败")
		return
	}
	httpx.Page(c, rows, total)
}

// AddRole 新增角色（角色 + 菜单权限为同一事务）
// @Router /system/role/add [post]
func (h *Handler) AddRole(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	var req RoleSaveRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}
	role, err := h.svc.AddRole(c.Request.Context(), req, op)
	if err != nil {
		h.writeErr(c, err, "角色不存在", "角色添加失败")
		return
	}
	httpx.OKMsg(c, "角色添加成功", role)
}

// EditRole 编辑角色（角色 + 菜单权限为同一事务）
// @Router /system/role/edit [put]
func (h *Handler) EditRole(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	var req RoleSaveRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}
	if err := h.svc.EditRole(c.Request.Context(), req, op); err != nil {
		h.writeErr(c, err, "角色不存在", "角色编辑失败")
		return
	}
	httpx.OKMsg(c, "角色编辑成功", nil)
}

// DeleteRole 删除角色（逻辑删除）
// @Router /system/role/delete/{roleId} [delete]
func (h *Handler) DeleteRole(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	roleID, ok := idParam(c, "roleId", "角色ID")
	if !ok {
		return
	}
	if err := h.svc.DeleteRole(c.Request.Context(), roleID, op); err != nil {
		h.writeErr(c, err, "角色不存在", "删除角色失败")
		return
	}
	httpx.OKMsg(c, "角色删除成功", nil)
}

// RoleMenus 角色菜单权限：data.{menus, checkedKeys}
// @Summary 获取角色菜单权限
// @Tags 角色管理
// @Router /system/role/menus/{roleId} [get]
func (h *Handler) RoleMenus(c *gin.Context) {
	roleID, ok := idParam(c, "roleId", "角色ID")
	if !ok {
		return
	}
	data, err := h.svc.RoleMenus(c.Request.Context(), roleID)
	if err != nil {
		h.writeErr(c, err, "角色不存在", "查询角色菜单权限失败")
		return
	}
	httpx.OKMsg(c, "获取角色菜单权限成功", data)
}

// ==================== 系统用户 ====================

// ListUsers 系统用户列表：rows 行为 sys_users 字段 + 单个 roles 对象
// @Summary 获取系统用户列表
// @Tags 系统用户管理
// @Router /system/user/list [get]
func (h *Handler) ListUsers(c *gin.Context) {
	page := httpx.ParsePage(c, 10, 100)
	orderBy, sortOrder := resolveOrder(c, allowedUserOrderColumns, "id")

	rows, total, err := h.svc.ListUsers(c.Request.Context(), UserListQuery{
		PageNum:  page.PageNum,
		PageSize: page.PageSize,
		Keyword:  c.Query("keyword"),
		Username: c.Query("username"),
		Nickname: c.Query("nickname"),
		Email:    c.Query("email"),
		Phone:    c.Query("phone"),
		// 缺省 -1 表示不过滤；status=0 是合法取值，必须与「未提供」区分
		Status:    int(httpx.QueryInt64(c, "status", -1)),
		OrderBy:   orderBy,
		SortOrder: sortOrder,
	})
	if err != nil {
		h.writeErr(c, err, "用户不存在", "查询用户列表失败")
		return
	}
	httpx.Page(c, rows, total)
}

// AddUser 新增系统用户
// @Router /system/user/add [post]
func (h *Handler) AddUser(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	var req UserAddRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}
	if err := h.svc.AddUser(c.Request.Context(), req, op); err != nil {
		h.writeErr(c, err, "用户不存在", "用户添加失败")
		return
	}
	httpx.OKMsg(c, "用户添加成功", nil)
}

// EditUser 编辑系统用户（只更新请求中出现的字段）
// @Router /system/user/edit [put]
func (h *Handler) EditUser(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	var req UserEditRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}
	if err := h.svc.EditUser(c.Request.Context(), req, op); err != nil {
		h.writeErr(c, err, "用户不存在", "用户编辑失败")
		return
	}
	httpx.OKMsg(c, "用户编辑成功", nil)
}

// DeleteUser 删除系统用户
// @Router /system/user/delete/{userId} [delete]
func (h *Handler) DeleteUser(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	userID, ok := idParam(c, "userId", "用户ID")
	if !ok {
		return
	}
	if err := h.svc.DeleteUser(c.Request.Context(), userID, op); err != nil {
		h.writeErr(c, err, "用户不存在", "删除用户失败")
		return
	}
	httpx.OKMsg(c, "用户删除成功", nil)
}

// ChangePassword 管理员重置他人密码
// @Summary 修改系统用户密码
// @Tags 系统用户管理
// @Router /system/user/change-password [put]
func (h *Handler) ChangePassword(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	var req UserPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}
	if err := h.svc.ChangePassword(c.Request.Context(), req, op); err != nil {
		h.writeErr(c, err, "用户不存在", "密码修改失败")
		return
	}
	httpx.OKMsg(c, "密码修改成功", nil)
}

// UserRoles 用户角色列表（数组放在 data）
// @Summary 获取用户角色
// @Tags 用户角色管理
// @Router /system/user/roles/{userId} [get]
func (h *Handler) UserRoles(c *gin.Context) {
	userID, ok := idParam(c, "userId", "用户ID")
	if !ok {
		return
	}
	roles, err := h.svc.UserRoles(c.Request.Context(), userID)
	if err != nil {
		h.writeErr(c, err, "用户不存在", "查询用户角色失败")
		return
	}
	httpx.OKMsg(c, "获取用户角色成功", roles)
}

// AssignRoles 分配用户角色
// @Summary 分配用户角色
// @Tags 用户角色管理
// @Router /system/user/roles/assign [post]
func (h *Handler) AssignRoles(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	var req UserRolesAssignRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}
	if err := h.svc.AssignRoles(c.Request.Context(), req, op); err != nil {
		h.writeErr(c, err, "用户不存在", "分配角色失败")
		return
	}
	httpx.OKMsg(c, "分配角色成功", nil)
}

// AllRoles 全部可用角色（数组放在 data；路径为 /system/roles/all）
// @Summary 获取所有角色
// @Tags 用户角色管理
// @Router /system/roles/all [get]
func (h *Handler) AllRoles(c *gin.Context) {
	roles, err := h.svc.AllRoles(c.Request.Context())
	if err != nil {
		h.writeErr(c, err, "角色不存在", "查询角色列表失败")
		return
	}
	httpx.OKMsg(c, "获取角色列表成功", roles)
}

// ==================== 辅助 ====================

// resolveOrder 解析排序参数：列名只能来自白名单（未命中回落 fallback），
// 方向只可能是 ASC / DESC（除显式 desc 外一律 ASC，避免把请求原值拼进 SQL）。
func resolveOrder(c *gin.Context, whitelist map[string]string, fallback string) (column, direction string) {
	column = whitelist[strings.TrimSpace(c.Query("orderByColumn"))]
	if column == "" {
		column = fallback
	}
	direction = "ASC"
	if strings.EqualFold(strings.TrimSpace(c.Query("isAsc")), "desc") {
		direction = "DESC"
	}
	return column, direction
}

// idParam 解析路径中的主键。
func idParam(c *gin.Context, name, label string) (int64, bool) {
	id, err := strconv.ParseInt(strings.TrimSpace(c.Param(name)), 10, 64)
	if err != nil || id <= 0 {
		httpx.Fail(c, httpx.CodeBadRequest, "无效的"+label)
		return 0, false
	}
	return id, true
}

// operatorOf 读取当前操作者（未认证时直接返回 401）。
func operatorOf(c *gin.Context) (Operator, bool) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return Operator{}, false
	}
	op := Operator{UserID: int64(userID)}
	if p, ok := middleware.GetPrincipal(c); ok && p != nil {
		op.Username = p.Username
	}
	return op, true
}

// writeErr 把领域错误映射为业务码（统一 HTTP 200 + code，符合前端契约）。
//
// notFoundMsg 用于 404 文案（部门 / 角色 / 用户各不相同）。
func (h *Handler) writeErr(c *gin.Context, err error, notFoundMsg, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, notFoundMsg)
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, domainMsg(err, ErrInvalidInput))
	case errors.Is(err, ErrConflict):
		httpx.Fail(c, httpx.CodeBadRequest, domainMsg(err, ErrConflict))
	case errors.Is(err, ErrSelfOperation):
		httpx.Fail(c, httpx.CodeBadRequest, domainMsg(err, ErrSelfOperation))
	case errors.Is(err, ErrInternal):
		httpx.Fail(c, httpx.CodeServerError, domainMsg(err, ErrInternal))
	default:
		slog.Error(fallback, "path", c.FullPath(), "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
	}
}

// domainMsg 去掉领域错误前缀，得到可直接展示的文案。
func domainMsg(err error, prefix error) string {
	return strings.TrimPrefix(err.Error(), prefix.Error()+": ")
}
