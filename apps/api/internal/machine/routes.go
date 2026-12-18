package machine

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Deps 机台领域依赖。
type Deps struct {
	DB *gorm.DB
}

// RegisterRoutes 注册机台领域路由。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	repo := NewRepository(deps.DB)
	svc := NewService(repo)
	h := NewHandler(svc)

	g := r.Group("/machine", mws...)
	{
		g.GET("/get-machines", h.List)
		g.POST("/start", h.Start)
		g.POST("/assign-order", h.AssignOrder)
		g.POST("/assign-employees", h.AssignEmployees)
		g.PUT("/update-status", h.UpdateStatus)
	}
}
