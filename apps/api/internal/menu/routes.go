package menu

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/middleware"
)

// Deps 菜单领域的依赖（由 routes 层注入）。
type Deps struct {
	DB *gorm.DB
}

// RegisterRoutes 在根路由上注册菜单领域路由。
//
// r 传根路由（gin.IRouter），认证等中间件由调用方通过 mws 传入，
// 这样「路径」在领域内可见，「谁能访问」在本次注册内声明清楚：
//
//   - /system/user/getRoutes —— 只要登录：任何已登录用户都必须能拿到自己的菜单，
//     前端动态路由依赖它，因此**不叠加**权限；
//   - 其余菜单管理接口 —— 叠加 system:menu:* 权限（超级管理员 *:*:* 恒放行）。
//
// 注意：/system 前缀由本函数内的 Group 生成，调用方不要再叠加。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	repo := NewRepository(deps.DB)
	svc := NewService(repo)
	h := NewHandler(svc)

	g := r.Group("/system", mws...)
	{
		// 当前登录用户的菜单：仅要求认证
		g.GET("/user/getRoutes", h.UserRoutes)

		// 菜单管理：需要 system:menu:* 权限
		admin := g.Group("", middleware.RequirePerms("system:menu:*"))
		{
			admin.GET("/get-menu-list", h.List)
			admin.POST("/add-menu", h.Add)
			admin.PUT("/edit-menu", h.Edit)
			admin.DELETE("/delete-menu", h.Delete)
			admin.GET("/get-routes", h.Routes)
		}
	}
}
