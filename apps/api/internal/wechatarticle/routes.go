package wechatarticle

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/platform/config"
)

type Deps struct {
	DB        *gorm.DB
	AI        config.AIConfig
	SecretKey string
	WeChat    config.WeChatConfig
}

// RegisterRoutes mounts the module under the authenticated /v1 router.
// Frontend paths keep the documented /api/... shape and resolve to
// /v1/api/... through the shared API base URL and gateway.
func RegisterRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(deps.DB, deps.AI, deps.SecretKey, deps.WeChat))
	g := r.Group("/api")
	{
		g.POST("/ai/generate", h.Generate)
		g.GET("/assets", h.ListAssets)
		g.POST("/assets/upload", h.UploadAsset)
		g.POST("/html/sanitize", h.SanitizeHTML)
		g.GET("/drafts", h.ListDrafts)
		g.POST("/drafts", h.CreateDraft)
		g.GET("/drafts/:draftId", h.GetDraft)
		g.PUT("/drafts/:draftId", h.UpdateDraft)
		g.DELETE("/drafts/:draftId", h.DeleteDraft)
		g.GET("/generations", h.ListGenerations)
		g.GET("/generations/:generationId", h.GetGeneration)
		g.DELETE("/generations/:generationId", h.DeleteGeneration)
	}
}
