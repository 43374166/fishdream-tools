// Package middleware 提供 Gin 中间件：认证、鉴权、限流、CORS。
//
// 设计约定：
//  1. 中间件不直接读环境变量，参数由 cmd/server 从 config 注入；
//  2. 所有中间件必须并发安全（禁止在锁外读写共享状态）；
//  3. 不启用常驻后台 goroutine，改用「按请求摊销清理」，避免生命周期泄漏。
package middleware

import "github.com/gin-gonic/gin"

// UserIDKey 上下文中的用户 ID 键（历史约定，控制器与前端均依赖）。
const UserIDKey = "userId"

// GetUserID 从上下文取用户 ID。
// 返回 (0,false) 表示未认证或类型不符。
func GetUserID(c *gin.Context) (int, bool) {
	v, exists := c.Get(UserIDKey)
	if !exists {
		return 0, false
	}
	id, ok := v.(int)
	if !ok || id <= 0 {
		return 0, false
	}
	return id, true
}
