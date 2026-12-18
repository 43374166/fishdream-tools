package auth

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/middleware"
	platformauth "FishDreamGo/internal/platform/auth"
	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/platform/cryptoutil"
)

// Deps 认证领域的依赖（由 cmd/server 在启动时注入）。
type Deps struct {
	DB                *gorm.DB
	Authenticator     *platformauth.Authenticator
	Manager           *platformauth.Manager
	WeChat            config.WeChatConfig
	SMTP              config.SMTPConfig
	AuthFlow          config.AuthFlowConfig
	SecretKey         string
	SuperAdminRoleKey string
	// Keyring 登录口令传输加密的密钥环。为 nil 时只接受明文口令（降级模式，
	// 启动时会打 warn），便于本地调试与尚未升级的调用方。
	Keyring *cryptoutil.Keyring
	// EncryptRequired 为 true 时拒绝明文口令（LOGIN_ENCRYPT_REQUIRED）。
	EncryptRequired bool
}

// RegisterRoutes 在根路由上注册认证领域路由。
//
// r 传根路由（gin.IRouter）；/auth/* 是公开接口（登录前无令牌可用），
// 因此 mws 一般留空，传了会作用于全部路径。
//
// 登录接口额外叠加 middleware.LoginRateLimit()：限流配置由 cmd/server 启动时的
// ConfigureLoginRateLimit 注入，未配置时它是空操作。只挂 /auth/login 是有意为之——
// 前端在 401 后会频繁调用 /auth/refresh-token，套用登录限流会把用户踢成登出循环。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewServiceFromDeps(deps)).
		WithKeyring(deps.Keyring).
		WithEncryptRequired(deps.EncryptRequired)

	g := r.Group("/auth", mws...)
	{
		g.POST("/login", middleware.LoginRateLimit(), h.Login)
		g.POST("/admin-login", middleware.LoginRateLimit(), h.AdminLogin)
		g.POST("/wx-login", h.WXLogin)
		g.POST("/refresh-token", h.RefreshToken)
		// 公钥接口同样挂登录限流：它每次返回的内容一样，但被高频拉取没有意义
		g.POST("/login-key", middleware.LoginRateLimit(), h.LoginKey)
	}
}
