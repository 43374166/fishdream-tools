package user

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/platform/storage"
)

// Deps 用户自助领域的依赖（由 cmd/server 在启动时注入）。
type Deps struct {
	DB      *gorm.DB
	Storage storage.Uploader
	// BcryptCost 密码哈希代价因子，取 config.JWT.BcryptCost；
	// 越界时回落 bcrypt.DefaultCost。
	BcryptCost int
}

// RegisterRoutes 在根路由上注册用户自助领域路由。
//
// r 传根路由（gin.IRouter），鉴权中间件由调用方通过 mws 传入：
// /api/user/* 是「已登录用户操作自己」的接口，只需认证、不需要额外权限，
// 因此 mws 传 middleware.NewAuthMiddleware(...)（在 cmd/server 中已是 authed 分组时
// 直接传该分组即可，不必重复叠加）。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewServiceFromDeps(deps))

	g := r.Group("/api/user", mws...)
	{
		g.GET("/profile", h.Profile)
		g.PUT("/profile", h.UpdateProfile)
		g.POST("/change-password", h.ChangePassword)
		g.POST("/avatar", h.UploadAvatar)
	}
}
