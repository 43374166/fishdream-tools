package ad

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// Deps 广告领域的依赖。
type Deps struct {
	DB *gorm.DB
}

// RegisterPublicRoutes 注册广告**公开**接口（无需登录）。
//
// 与 RegisterRoutes 分开的原因：GET /ad/list 是客户端匿名读取的接口，
// 必须挂在鉴权中间件之外，由调用方在 routes 层统一注册。
func RegisterPublicRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewService(NewRepository(deps.DB)))

	// 复制一份，避免 append 反过来修改调用方传入的切片
	handlers := make([]gin.HandlerFunc, 0, len(mws)+1)
	handlers = append(handlers, mws...)
	handlers = append(handlers, h.PublicList)

	r.GET("/ad/list", handlers...)
}

// RegisterRoutes 注册后台管理路由（需登录）。
//
// 权限标识 ad:manage:* 由调用方通过 mws 传入，与 sys_menu.perms 对应。
// 路径形状刻意保持「静态段在前」：/ad/manage/list、/ad/manage/create、
// /ad/manage/update/:id …，避免 gin 路由树里静态段与通配段互相冲突。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewService(NewRepository(deps.DB)))

	g := r.Group("/ad/manage", mws...)
	{
		g.GET("/list", h.List)
		g.GET("/positions", h.Positions)
		g.GET("/detail/:id", h.Detail)
		g.POST("/create", h.Create)
		g.PUT("/update/:id", h.Update)
		g.PUT("/status/:id", h.UpdateStatus)
		g.DELETE("/delete/:id", h.Delete)
	}
}
