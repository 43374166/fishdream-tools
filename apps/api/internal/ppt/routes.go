package ppt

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

func RegisterRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(deps.DB, deps.Upload, deps.AI, deps.SecretKey))
	g := r.Group("/ppt")
	{
		g.POST("/extract", h.Extract)
		g.POST("/generate", h.Generate)
	}
}
