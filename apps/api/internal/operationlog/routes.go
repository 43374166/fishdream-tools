package operationlog

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/middleware"
)

// Deps 操作日志领域的依赖。
type Deps struct {
	DB *gorm.DB
}

// RegisterRoutes 注册操作日志查询 / 清理路由。
//
// 权限标识 system:operlog:* 与 sys_menu.perms 保持一致；
// 日志写入由 Middleware 完成，不在这里注册。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	svc := NewService(NewRepository(deps.DB))
	h := NewHandler(svc)

	g := r.Group("/system/operation-log", mws...)
	perm := g.Group("", middleware.RequirePerms("system:operlog:*"))
	{
		perm.GET("/list", h.List)
		perm.GET("/:id", h.Detail)
		// 删除：前端 axios 用 DELETE + body 或 POST 都兼容
		perm.POST("/delete", h.Delete)
		perm.DELETE("", h.Delete)
		perm.POST("/clear", h.Clear)
	}
}
