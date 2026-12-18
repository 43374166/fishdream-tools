package ai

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

func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewService(
		deps.DB,
		deps.Upload,
		deps.AI,
		deps.SecretKey,
	))
	g := r.Group("/ai", mws...)
	{
		g.GET("/overview", h.Overview)
		g.POST("/contracts/analyze", h.AnalyzeContract)
		g.POST("/contracts/analyze-text", h.AnalyzeContractText)
		g.POST("/ocr/process", h.ProcessOCR)
		g.GET("/tasks", h.ListTasks)
		g.GET("/tasks/:id", h.TaskDetail)
		g.DELETE("/tasks/:id", h.DeleteTask)
	}
}

func RegisterAdminRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewAdminHandler(NewSettingsService(deps.DB, deps.AI, deps.SecretKey))
	g := r.Group("/ai/admin", mws...)
	{
		g.GET("/settings", h.GetSettings)
		g.PUT("/settings", h.SaveSettings)
		g.POST("/test", h.TestConnection)
	}
}
