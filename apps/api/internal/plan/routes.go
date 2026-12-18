package plan

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/platform/config"
)

type Deps struct {
	DB        *gorm.DB
	Upload    config.UploadConfig
	AI        config.AIConfig
	SecretKey string
}

// RegisterRoutes mounts owner-only photography planning endpoints under the
// authenticated /v1 router. Frontend requests use /api/plan/... because the
// shared API base already carries /v1.
func RegisterRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(deps.DB, deps.Upload, deps.AI, deps.SecretKey))
	g := r.Group("/api/plan")
	{
		g.POST("/generate", h.Generate)
		g.GET("/projects", h.ListProjects)
		g.POST("/projects", h.CreateProject)
		g.GET("/projects/:id", h.GetProject)
		g.PUT("/projects/:id", h.UpdateProject)
		g.DELETE("/projects/:id", h.DeleteProject)
		g.POST("/projects/:id/assets", h.UploadAsset)
		g.DELETE("/projects/:id/assets/:assetId", h.DeleteAsset)
		g.POST("/:id/share", h.ShareProject)
	}
}

// RegisterPublicRoutes mounts token-based share endpoints outside the login
// middleware. Permission and expiry are enforced by the service for every
// GET and PUT request.
func RegisterPublicRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(deps.DB, deps.Upload, deps.AI, deps.SecretKey))
	g := r.Group("/api/share")
	{
		g.GET("/:token", h.GetShare)
		g.PUT("/:token/plan", h.SaveShare)
	}
}
