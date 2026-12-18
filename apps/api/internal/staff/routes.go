package staff

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Deps 员工领域依赖。
type Deps struct {
	DB *gorm.DB
}

// RegisterRoutes 注册员工领域路由。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	repo := NewRepository(deps.DB)
	svc := NewService(repo)
	h := NewHandler(svc)

	g := r.Group("/staff", mws...)
	{
		g.GET("/get-list", h.List)
		g.GET("/get-options", h.Options)
		g.POST("/add-staff", h.Add)
		g.PUT("/update-staff", h.Update)
		g.DELETE("/delete-staff", h.Delete)
	}
}
