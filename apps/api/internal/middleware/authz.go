package middleware

import (
	"errors"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/platform/auth"
	"FishDreamGo/internal/platform/httpx"
)

const principalKey = "principal"

// NewAuthMiddleware 构造认证中间件。
//
// 与前端契约保持一致：
//   - 前端发送的是**裸 token**（无 "Bearer " 前缀），两种形式都接受；
//   - 认证失败返回 HTTP 401，前端据此弹「登录已过期」；
//   - 不回传解析错误细节。
//
// rbacEnabled=false 时只校验登录状态（应急开关，等同历史行为）。
func NewAuthMiddleware(mgr *auth.Manager, store *auth.Store, rbacEnabled bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		raw := c.GetHeader("Authorization")
		token := trimBearer(raw)
		if token == "" {
			httpx.Unauthorized(c, "请传入token")
			return
		}

		claims, err := mgr.Parse(token, auth.TokenAccess)
		if err != nil {
			httpx.Unauthorized(c, "token 无效或已过期，请重新登录")
			return
		}
		c.Set(UserIDKey, claims.UserID)

		if !rbacEnabled || store == nil {
			c.Next()
			return
		}

		// 加载身份与权限（带缓存），用于后续 RequirePerms 判定
		p, err := store.Get(c.Request.Context(), claims.UserID)
		if err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				httpx.Unauthorized(c, "账号不存在或已被删除，请重新登录")
				return
			}
			httpx.Fail(c, httpx.CodeServerError, "权限加载失败，请稍后重试")
			c.Abort()
			return
		}
		if p.Status != 1 {
			httpx.Unauthorized(c, "账号已停用，请联系管理员")
			return
		}
		c.Set(principalKey, p)
		c.Next()
	}
}

// GetPrincipal 从上下文取当前用户身份。
func GetPrincipal(c *gin.Context) (*auth.Principal, bool) {
	v, exists := c.Get(principalKey)
	if !exists {
		return nil, false
	}
	p, ok := v.(*auth.Principal)
	return p, ok
}

// RequirePerms 要求当前用户拥有指定权限之一（超级管理员直接放行）。
// 若上下文没有 principal（RBAC 未启用），则放行，保持向后兼容。
func RequirePerms(perms ...string) gin.HandlerFunc {
	return func(c *gin.Context) {
		p, ok := GetPrincipal(c)
		if !ok {
			c.Next()
			return
		}
		for _, perm := range perms {
			if p.Can(perm) {
				c.Next()
				return
			}
		}
		httpx.Forbidden(c, "没有操作权限")
	}
}

// RequireSuperAdmin 要求超级管理员身份。
func RequireSuperAdmin() gin.HandlerFunc {
	return func(c *gin.Context) {
		p, ok := GetPrincipal(c)
		if !ok {
			c.Next()
			return
		}
		if p.SuperAdmin {
			c.Next()
			return
		}
		httpx.Forbidden(c, "该操作仅限超级管理员")
	}
}

func trimBearer(raw string) string {
	raw = strings.TrimSpace(raw)
	if len(raw) > 7 && strings.EqualFold(raw[:7], "Bearer ") {
		return strings.TrimSpace(raw[7:])
	}
	return raw
}
