package middleware

import (
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

// NewCORS 返回 CORS 中间件。
//
// 安全说明：原实现无条件返回 Access-Control-Allow-Origin: *，
// 任何站点都能携带用户 token 调用本服务。现在改为按白名单回显 Origin；
// 白名单为空时（仅本地开发）才退化为通配，且此时不允许携带凭证。
func NewCORS(allowedOrigins []string, maxAge time.Duration) gin.HandlerFunc {
	allowAll := len(allowedOrigins) == 0
	allowed := make(map[string]struct{}, len(allowedOrigins))
	for _, o := range allowedOrigins {
		allowed[strings.ToLower(strings.TrimSpace(o))] = struct{}{}
	}
	if maxAge <= 0 {
		maxAge = 12 * time.Hour
	}
	allowHeaders := strings.Join([]string{
		"Content-Type", "Authorization", "X-Request-Id", "Clientid", "encrypt-key", "Accept", "Origin",
	}, ", ")

	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		// Vary 必须设置：否则 CDN/代理会把带 CORS 头的响应错误复用给其它来源
		c.Header("Vary", "Origin")

		switch {
		case origin == "":
			// 同源请求或服务端调用，无需 CORS 头
		case allowAll:
			c.Header("Access-Control-Allow-Origin", "*")
		default:
			if _, ok := allowed[strings.ToLower(origin)]; ok {
				c.Header("Access-Control-Allow-Origin", origin)
				c.Header("Access-Control-Allow-Credentials", "true")
			} else {
				// 非白名单来源：不回 CORS 头，由浏览器拦截；预检直接 403
				if c.Request.Method == http.MethodOptions {
					c.AbortWithStatus(http.StatusForbidden)
					return
				}
			}
		}

		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", allowHeaders)
		c.Header("Access-Control-Expose-Headers", "X-Request-Id")
		c.Header("Access-Control-Max-Age", strconv.Itoa(int(maxAge.Seconds())))

		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}
