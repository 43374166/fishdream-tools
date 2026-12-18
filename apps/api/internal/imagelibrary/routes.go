package imagelibrary

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/platform/storage"
)

type Deps struct {
	DB     *gorm.DB
	Upload config.UploadConfig
	Store  storage.Uploader
}

// RegisterRoutes mounts the per-user image library on the authenticated router.
func RegisterRoutes(r gin.IRouter, deps Deps) {
	uploader := deps.Store
	if uploader == nil {
		uploader = storage.New(deps.Upload)
	}
	h := NewHandler(NewService(deps.DB, uploader))
	g := r.Group("/api/image-library")
	{
		g.GET("/images", h.List)
		g.POST("/images/upload", h.Upload)
		g.DELETE("/images/:imageId", h.Delete)
	}
}
