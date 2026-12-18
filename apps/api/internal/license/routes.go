package license

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Deps 激活码领域的依赖。
type Deps struct {
	DB *gorm.DB
}

// RegisterRoutes 在根路由上注册激活码领域路由。
//
// r 传根路由（gin.IRouter），权限等中间件由调用方通过 mws 传入，
// 这样「路径」在领域内可见，「谁能访问」集中在 routes 层。
// 注意：/license 前缀由本函数内的 Group 生成，调用方不要再叠加。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewService(NewRepository(deps.DB)))

	g := r.Group("/license", mws...)
	{
		g.POST("/issue", h.Issue)
		g.GET("/list", h.List)
		g.DELETE("/:id", h.Delete)
		g.POST("/verify", h.Verify)
		g.GET("/public-key", h.PublicKey)
	}
}
