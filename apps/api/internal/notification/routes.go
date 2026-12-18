package notification

import (
	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
)

// RegisterRoutes 注册通知领域路由。
//
// 权限约定：
//   - /system/my-notifications/**  任意登录用户，只能读写自己的状态；
//   - /system/notifications/**     后台管理（发布 / 删除），需要 system:notice:*。
//
// 传入 svc 而不是 *gorm.DB，是为了让 website / order 等领域复用同一个 Service
// 投递通知（见 routes.SetupRoutes）。
func RegisterRoutes(r gin.IRouter, svc *Service) {
	h := NewHandler(svc)

	mine := r.Group("/system/my-notifications")
	{
		mine.GET("", h.List)
		mine.GET("/unread-count", h.UnreadCount)
		mine.POST("/read", h.MarkRead)
		mine.POST("/read-all", h.MarkAllRead)
		mine.POST("/hide", h.Hide)
		mine.POST("/hide-all", h.HideAll)
	}

	admin := r.Group("/system/notifications", middleware.RequirePerms("system:notice:*"))
	{
		admin.POST("", h.Create)
		admin.DELETE("/:id", h.Delete)
	}
}
