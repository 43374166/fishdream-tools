package system

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	// 平台层鉴权组件（令牌管理器 + 权限缓存）。
	// 领域包与平台包同名，这里显式取别名 auth，与 Deps 中的类型保持一致。
	auth "FishDreamGo/internal/platform/auth"
)

// Deps 系统管理领域的依赖（由 routes 层注入）。
type Deps struct {
	DB *gorm.DB
	// PermStore 权限缓存：角色 / 用户角色变更后失效，使新权限立即生效。
	PermStore *auth.Store
	// TokenMgr 令牌管理器：改密 / 改角色 / 删号后吊销目标用户的令牌。
	TokenMgr *auth.Manager
	// BcryptCost 口令哈希代价因子（取 config.JWT.BcryptCost）。
	// 省略或越界时回落 bcrypt.DefaultCost。
	BcryptCost int
}

// RegisterRoutes 在根路由上注册系统管理领域路由。
//
// r 传根路由（gin.IRouter），权限中间件由调用方通过 mws 传入——
// 部门 / 角色 / 系统用户没有对应菜单项，无法通过 sys_menu.perms 授权，
// 因此调用方必须传 middleware.RequireSuperAdmin()：
//
//	system.RegisterRoutes(r, system.Deps{
//		DB: deps.DB, PermStore: deps.PermStore, TokenMgr: deps.TokenManager, BcryptCost: deps.BcryptCost,
//	}, middleware.RequireSuperAdmin())
//
// ⚠️ 接入时必须删除 routes.go 中对应的旧注册（admin.GET("/dept/list", ...) 等）：
// gin 不允许同一 method+path 重复注册（会 panic），且新接口本身就是它们的替代实现
// （控制器 controllers/system_admin.go 保持不变，仅停止挂载）。
//
// /system 前缀由本函数内的 Group 生成，调用方不要再叠加。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewServiceFromDeps(deps))

	g := r.Group("/system", mws...)
	{
		// 部门管理
		g.GET("/dept/list", h.ListDepts)
		g.GET("/dept/tree", h.DeptTree)
		g.POST("/dept/add", h.AddDept)
		g.PUT("/dept/edit", h.EditDept)
		g.DELETE("/dept/delete/:deptId", h.DeleteDept)

		// 角色管理
		g.GET("/role/list", h.ListRoles)
		g.POST("/role/add", h.AddRole)
		g.PUT("/role/edit", h.EditRole)
		g.DELETE("/role/delete/:roleId", h.DeleteRole)
		g.GET("/role/menus/:roleId", h.RoleMenus)

		// 系统用户管理
		g.GET("/admin/users", h.ListAdminUsers)
		g.GET("/admin/users/:id", h.GetAdminUserDetail)
		g.PUT("/admin/users/:id/status", h.UpdateAdminUserStatus)
		g.GET("/user/list", h.ListUsers)
		g.POST("/user/add", h.AddUser)
		g.PUT("/user/edit", h.EditUser)
		g.DELETE("/user/delete/:userId", h.DeleteUser)
		g.PUT("/user/change-password", h.ChangePassword)

		// 用户角色
		g.GET("/user/roles/:userId", h.UserRoles)
		g.POST("/user/roles/assign", h.AssignRoles)
		g.GET("/roles/all", h.AllRoles)
	}
}
