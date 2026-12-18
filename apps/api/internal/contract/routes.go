package contract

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

// RegisterRoutes exposes contract management to every authenticated user.
// All queries are scoped by the authenticated user ID.
func RegisterRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(deps.DB, deps.Upload, deps.AI, deps.SecretKey))
	g := r.Group("/contracts")
	{
		g.GET("", h.List)
		g.GET("/stats", h.Stats)
		g.POST("", h.Create)
		g.POST("/import", h.Import)
		g.POST("/ai-draft", h.GenerateDraft)
		g.POST("/:id/normalize", h.NormalizeFormatting)
		g.GET("/:id", h.Detail)
		g.PUT("/:id", h.Update)
		g.DELETE("/:id", h.Delete)
	}
}
