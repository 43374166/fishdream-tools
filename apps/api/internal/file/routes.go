package file

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/platform/storage"
)

// Deps 文件领域的依赖。
type Deps struct {
	DB      *gorm.DB
	Upload  config.UploadConfig
	Storage storage.Uploader
}

// RegisterRoutes 在根路由上注册文件领域路由。
//
// r 传根路由（gin.IRouter），权限等中间件由调用方通过 mws 传入，
// 这样「路径」在领域内可见，「谁能访问」集中在 routes 层。
// 注意：/file 前缀由本函数内的 Group 生成，调用方不要再叠加。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewServiceFromDeps(deps))

	g := r.Group("/file", mws...)
	{
		// 分片上传与断点续传（需登录 + 上传/管理权限）
		g.POST("/upload-chunk", h.UploadChunk)
		g.GET("/uploaded-chunks", h.UploadedChunks)
		g.DELETE("/chunks", h.DeleteChunks)
		g.POST("/merge", h.Merge)
		g.POST("/check", h.Check)
		// 文件库与回收站（需登录 + 管理权限）
		g.GET("/list", h.List)
		g.DELETE("/delete/:id", h.Delete)
		g.POST("/restore/:id", h.Restore)
		g.DELETE("/delete-permanent/:id", h.DeletePermanent)
	}
}
