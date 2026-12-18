package membership

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

type Deps struct {
	DB *gorm.DB
}

func RegisterRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(deps.DB))
	g := r.Group("/membership")
	g.GET("/status", h.Status)
}

func RegisterPublicRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(deps.DB))
	g := r.Group("/membership")
	g.GET("/public-info", h.PublicInfo)
}

func RegisterAdminRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewService(deps.DB))
	g := r.Group("/membership/admin", mws...)
	{
		g.GET("/settings", h.GetSettings)
		g.PUT("/settings", h.SaveSettings)
		g.GET("/users", h.ListUsers)
		g.POST("/users/:id/grant", h.Grant)
		g.POST("/users/:id/revoke", h.Revoke)
	}
}
