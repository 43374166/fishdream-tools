package website

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/notification"
)

// Deps 官网留言领域的依赖。
type Deps struct {
	DB *gorm.DB
	// MaxPerIPPerHour 同一来源 IP 每小时最多提交条数（<=0 表示不限制）
	MaxPerIPPerHour int
	// Notifier 站内通知投递器；为 nil 时不发通知（测试 / 精简部署）
	Notifier *notification.Service
}

// RegisterPublicRoutes 注册官网**公开**接口（无需登录）。
//
// 与 RegisterRoutes 分开的原因：POST /website/contact 是唯一允许匿名写入的接口，
// 它必须挂在鉴权中间件之外，并且由调用方传入更严格的限流中间件（mws）。
func RegisterPublicRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewService(NewRepository(deps.DB), deps.MaxPerIPPerHour), deps.Notifier)

	// 复制一份，避免 append 反过来修改调用方传入的切片
	handlers := make([]gin.HandlerFunc, 0, len(mws)+1)
	handlers = append(handlers, mws...)
	handlers = append(handlers, h.Submit)

	r.POST("/website/contact", handlers...)
}

// RegisterAuthenticatedRoutes 注册工具内已登录用户的反馈提交接口。
// 反馈会写入 website_messages，并在后台「反馈意见」中统一处理。
func RegisterAuthenticatedRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(NewRepository(deps.DB), deps.MaxPerIPPerHour), deps.Notifier)
	r.POST("/feedback/submit", h.SubmitFeedback)
}

// RegisterRoutes 注册后台管理路由（需登录）。
//
// 权限标识 website:message:* 由调用方通过 mws 传入，与 sys_menu.perms 对应。
// 注意：/website/message 前缀由本函数内的 Group 生成，调用方不要再叠加。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewService(NewRepository(deps.DB), deps.MaxPerIPPerHour), deps.Notifier)

	g := r.Group("/website/message", mws...)
	{
		// 静态路径必须写在 /:id 之前，语义更清晰（gin 路由树两者可共存）
		g.GET("/list", h.List)
		g.GET("/unread-count", h.UnreadCount)
		g.GET("/:id", h.Detail)
		g.PUT("/:id/status", h.UpdateStatus)
		g.DELETE("/:id", h.Delete)
	}
}
