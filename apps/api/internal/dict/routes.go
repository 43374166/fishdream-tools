package dict

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/middleware"
)

// Deps 字典领域的依赖（由 routes 层注入）。
type Deps struct {
	DB *gorm.DB
}

// RegisterRoutes 在根路由上注册字典领域路由。
//
// r 传根路由（gin.IRouter），认证等中间件由调用方通过 mws 传入，
// 字典管理接口统一叠加 system:dict:* 权限（超级管理员 *:*:* 恒放行）。
//
// 注意：/system 前缀由本函数内的 Group 生成，调用方不要再叠加。
func RegisterRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	repo := NewRepository(deps.DB)
	svc := NewService(repo)
	h := NewHandler(svc)

	g := r.Group("/system", mws...)
	{
		dict := g.Group("", middleware.RequirePerms("system:dict:*"))
		{
			dict.GET("/get-dict-type-list", h.ListTypes)
			dict.POST("/add-dict-type", h.AddType)
			dict.PUT("/edit-dict-type", h.EditType)
			dict.DELETE("/delete-dict-type", h.DeleteType)

			dict.GET("/get-dict-data-list", h.ListData)
			dict.POST("/add-dict-data", h.AddData)
			dict.PUT("/edit-dict-data", h.EditData)
			dict.DELETE("/delete-dict-data", h.DeleteData)

			dict.GET("/getDictData-byType/:dictType", h.DataByType)

			// 兼容前端既有调用方式（md2card/src/api/System/dict.ts 的编辑/删除用 POST + body）：
			// 只注册 PUT/DELETE 时前端会收到 404/405。
			dict.POST("/edit-dict-type", h.EditType)
			dict.POST("/delete-dict-type", h.DeleteType)
			dict.POST("/delete-dict-data", h.DeleteData)
		}
	}
}
