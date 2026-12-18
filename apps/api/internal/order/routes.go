package order

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/platform/storage"
)

// Deps 订单领域的依赖。
type Deps struct {
	DB      *gorm.DB
	Storage storage.Uploader
}

// RegisterRoutes 在根路由上注册订单领域路由。
//
// r 传根路由（gin.IRouter），权限等中间件由调用方通过 mws 传入，
// 这样「路径」在领域内可见，「谁能访问」集中在 routes 层。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	repo := NewRepository(deps.DB)
	svc := NewService(repo)
	h := NewHandler(svc, deps.Storage)

	g := r.Group("/order", mws...)
	{
		g.GET("/get-orders", h.List)
		g.POST("/add-order", h.Create)
		g.PUT("/update-order", h.Update)
		g.DELETE("/delete-order", h.Delete)
		g.GET("/get-order-detail/:id", h.Detail)
		g.POST("/upload-file", h.UploadImage)
	}
}
