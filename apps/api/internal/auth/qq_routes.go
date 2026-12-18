package auth

import (
	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
)

func RegisterQQPublicRoutes(r gin.IRouter, deps Deps) {
	svc := NewQQOAuthService(deps.DB, deps.Authenticator, deps.Manager, deps.SecretKey)
	h := NewQQHandler(svc)
	g := r.Group("/auth/qq")
	{
		g.GET("/availability", h.Availability)
		g.POST("/authorize", middleware.LoginRateLimit(), h.Authorize)
		g.POST("/qr/create", middleware.LoginRateLimit(), h.CreateQR)
		g.POST("/qr/status", h.QRStatus)
		g.GET("/callback", h.Callback)
		g.POST("/exchange", middleware.LoginRateLimit(), h.Exchange)
	}
}

func RegisterQQAdminRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	svc := NewQQOAuthService(deps.DB, deps.Authenticator, deps.Manager, deps.SecretKey)
	h := NewQQHandler(svc)
	g := r.Group("/auth/qq/admin", mws...)
	{
		g.GET("/settings", h.GetSettings)
		g.PUT("/settings", h.SaveSettings)
	}
}

// RegisterQQAuthenticatedRoutes 注册已登录用户的 QQ 绑定/解绑接口。
// 调用方必须传入已挂载认证中间件的路由组。
func RegisterQQAuthenticatedRoutes(r gin.IRouter, deps Deps) {
	svc := NewQQOAuthService(deps.DB, deps.Authenticator, deps.Manager, deps.SecretKey)
	h := NewQQHandler(svc)
	g := r.Group("/auth/qq")
	{
		g.POST("/bind", middleware.LoginRateLimit(), h.StartBind)
		g.POST("/unbind", h.Unbind)
	}
}
