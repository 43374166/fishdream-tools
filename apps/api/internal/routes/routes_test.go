package routes_test

import (
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/routes"
)

// 业务接口必须全部挂在版本前缀 /v1 之下，这是对外契约的一部分：
// 以后有人新增路由时直接挂到 engine 上（漏掉分组），这个测试会当场失败。
//
// 不在版本前缀下的只有运维端点与静态文件（/healthz、/readyz、/metrics、/uploads）。
func TestBusinessRoutesAreVersioned(t *testing.T) {
	gin.SetMode(gin.TestMode)
	engine := gin.New()

	// 与 cmd/server/main.go 的注册方式保持一致（运维端点不带版本前缀）
	engine.GET("/healthz", func(*gin.Context) {})

	v1 := engine.Group(routes.APIPrefix)
	routes.SetupAuthRoutes(v1, routes.Deps{})
	authed := v1.Group("", middleware.NewAuthMiddleware(nil, nil, false))
	routes.SetupRoutes(authed, routes.Deps{})

	seen := 0
	registered := make(map[string]bool, len(engine.Routes()))
	for _, r := range engine.Routes() {
		registered[r.Method+" "+r.Path] = true
		if r.Path == "/healthz" {
			continue
		}
		seen++
		if r.Path != routes.APIPrefix && !strings.HasPrefix(r.Path, routes.APIPrefix+"/") {
			t.Errorf("%s %s 未挂在 %s 前缀下", r.Method, r.Path, routes.APIPrefix)
		}
		t.Logf("已注册: %s %s", r.Method, r.Path)
	}
	if seen == 0 {
		t.Fatal("未注册任何业务路由，测试失效")
	}

	// 关键对外接口的锚点：任何一个缺失都说明版本前缀或注册顺序被改坏了
	for _, want := range []string{
		"POST /v1/auth/login",
		"POST /v1/auth/admin-login",
		"POST /v1/auth/register",
		"POST /v1/auth/qr/create",
		"POST /v1/auth/qr/confirm",
		"GET /v1/auth/qq/availability",
		"POST /v1/auth/qq/authorize",
		"POST /v1/auth/qq/qr/create",
		"POST /v1/auth/qq/qr/status",
		"GET /v1/auth/qq/callback",
		"POST /v1/auth/qq/exchange",
		"POST /v1/auth/qq/bind",
		"POST /v1/auth/qq/unbind",
		"POST /v1/feedback/submit",
		"POST /v1/ai/contracts/analyze",
		"GET /v1/contracts",
		"POST /v1/contracts",
		"POST /v1/contracts/import",
		"POST /v1/contracts/ai-draft",
		"POST /v1/contracts/:id/normalize",
		"POST /v1/ppt/extract",
		"POST /v1/ppt/generate",
		"POST /v1/ai/markdown/assist",
		"POST /v1/api/data-analysis/analyze",
		"POST /v1/api/ai/generate",
		"GET /v1/api/assets",
		"POST /v1/api/assets/upload",
		"POST /v1/api/html/sanitize",
		"GET /v1/ai/admin/settings",
		"PUT /v1/ai/admin/settings",
		"POST /v1/ai/admin/test",
		"GET /v1/ad/list",
		"POST /v1/website/contact",
		"GET /v1/ws/performance",
		"GET /v1/api/user/profile",
		"GET /v1/system/user/getRoutes",
		"GET /v1/system/admin/users",
		"GET /v1/system/admin/users/:id",
		"PUT /v1/system/admin/users/:id/status",
		"GET /v1/mail/admin/settings",
		"POST /v1/mail/admin/broadcast",
	} {
		if !registered[want] {
			t.Errorf("缺少接口: %s", want)
		}
	}
}
