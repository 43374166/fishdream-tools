package markdownai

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
	g := r.Group("/ai/markdown")
	{
		g.POST("/assist", h.Assist)
	}
}
