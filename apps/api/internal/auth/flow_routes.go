package auth

import (
	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
)

func RegisterFlowRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewFlowHandler(NewFlowService(
		deps.DB,
		deps.Authenticator,
		deps.Manager,
		deps.SMTP,
		deps.SecretKey,
		deps.AuthFlow,
	))
	g := r.Group("/auth", mws...)
	{
		g.POST("/email-code", middleware.LoginRateLimit(), h.SendRegisterCode)
		g.POST("/register", middleware.LoginRateLimit(), h.Register)
		g.POST("/password-reset-code", middleware.LoginRateLimit(), h.SendResetCode)
		g.POST("/reset-password", middleware.LoginRateLimit(), h.ResetPassword)
		g.POST("/qr/create", middleware.LoginRateLimit(), h.CreateQR)
		g.GET("/qr/status", h.QRStatus)
	}
}

func RegisterAuthenticatedFlowRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewFlowHandler(NewFlowService(
		deps.DB,
		deps.Authenticator,
		deps.Manager,
		deps.SMTP,
		deps.SecretKey,
		deps.AuthFlow,
	))
	g := r.Group("/auth/qr", mws...)
	{
		g.POST("/scan", h.ScanQR)
		g.POST("/confirm", h.ConfirmQR)
	}
}
