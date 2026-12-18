package videoplan

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/platform/config"
)

type Deps struct {
	DB        *gorm.DB
	AI        config.AIConfig
	SecretKey string
}

func RegisterRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(deps.DB, deps.AI, deps.SecretKey))
	g := r.Group("/api/video-plan")
	{
		g.POST("/generate", h.Generate)
		g.GET("/projects", h.ListProjects)
		g.POST("/projects", h.CreateProject)
		g.GET("/projects/:id", h.GetProject)
		g.PUT("/projects/:id", h.UpdateProject)
		g.DELETE("/projects/:id", h.DeleteProject)
		g.POST("/:id/share", h.ShareProject)
	}
}

func RegisterPublicRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(deps.DB, deps.AI, deps.SecretKey))
	g := r.Group("/api/video-share")
	{
		g.GET("/:token", h.GetShare)
		g.PUT("/:token/plan", h.SaveShare)
	}
}
