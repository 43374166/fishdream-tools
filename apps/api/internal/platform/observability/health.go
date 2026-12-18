package observability

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log/slog"
	"net/http"
	"runtime"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/logger"
)

// RequestIDHeader 前端会主动携带的请求追踪头。
const RequestIDHeader = "X-Request-Id"

const requestIDKey = "request_id"

// Middleware 一次性完成：请求 ID 注入 + 结构化访问日志 + 指标采集。
//
// 说明：原实现依赖 gin.Logger() 输出非结构化文本，且没有请求 ID，
// 排障时无法把一次前端的报错与后端日志关联起来。
func Middleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		// 1) 请求 ID：优先复用前端传入的（md2card 每个请求都会带 X-Request-Id）
		rid := strings.TrimSpace(c.GetHeader(RequestIDHeader))
		if rid == "" || len(rid) > 64 {
			rid = newRequestID()
		}
		c.Set(requestIDKey, rid)
		c.Writer.Header().Set(RequestIDHeader, rid)

		// 2) 带 request_id 的请求级 logger 放入 context，业务代码用 logger.From(ctx) 取
		reqLogger := slog.Default().With("request_id", rid)
		ctx := logger.WithContext(c.Request.Context(), reqLogger)
		c.Request = c.Request.WithContext(ctx)

		start := time.Now()
		c.Next()
		elapsed := time.Since(start)

		// 3) 指标（用路由模板而不是原始 URL，避免标签基数爆炸）
		reg.observe(c.Request.Method, c.FullPath(), c.Writer.Status(), elapsed)

		// 4) 访问日志：静态资源与健康检查降为 debug，避免刷屏
		path := c.FullPath()
		level := slog.LevelInfo
		if strings.HasPrefix(c.Request.URL.Path, "/uploads/") ||
			path == "/healthz" || path == "/readyz" || path == "/metrics" {
			level = slog.LevelDebug
		}
		if c.Writer.Status() >= 500 {
			level = slog.LevelError
		}

		attrs := []any{
			"method", c.Request.Method,
			"path", c.Request.URL.Path,
			"status", c.Writer.Status(),
			"latency_ms", float64(elapsed.Microseconds()) / 1000.0,
			"client_ip", c.ClientIP(),
			"size", c.Writer.Size(),
		}
		if uid, ok := middleware.GetUserID(c); ok {
			attrs = append(attrs, "user_id", uid)
		}
		if errs := c.Errors.ByType(gin.ErrorTypePrivate).String(); errs != "" {
			attrs = append(attrs, "errors", errs)
		}
		reqLogger.Log(c.Request.Context(), level, "http_request", attrs...)
	}
}

// RequestID 从上下文读取请求 ID。
func RequestID(c *gin.Context) string {
	if v, ok := c.Get(requestIDKey); ok {
		if s, ok := v.(string); ok {
			return s
		}
	}
	return ""
}

func newRequestID() string {
	b := make([]byte, 12)
	if _, err := rand.Read(b); err != nil {
		return fmt.Sprintf("%d", time.Now().UnixNano())
	}
	return hex.EncodeToString(b)
}

// Deps 健康检查与指标所需的依赖。
type Deps struct {
	DB *gorm.DB
	// Ready 可选的额外就绪检查（例如外部依赖探活）
	Ready []func(ctx context.Context) error
}

// RegisterRoutes 注册 /healthz、/readyz、/metrics（均为公开路由）。
//
//	/healthz  存活探针：只要进程能响应即 200
//	/readyz   就绪探针：数据库可 ping 通才 200，否则 503（供 LB/K8s 摘流）
//	/metrics  Prometheus 文本格式指标
func RegisterRoutes(r gin.IRouter, deps Deps) {
	r.GET("/healthz", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok", "time": time.Now().Format(time.RFC3339)})
	})

	r.GET("/readyz", func(c *gin.Context) {
		ctx, cancel := context.WithTimeout(c.Request.Context(), 3*time.Second)
		defer cancel()

		checks := gin.H{}
		ready := true

		if deps.DB != nil {
			if sqlDB, err := deps.DB.DB(); err == nil {
				if err := sqlDB.PingContext(ctx); err != nil {
					checks["database"] = "down: " + err.Error()
					ready = false
				} else {
					checks["database"] = "up"
				}
			} else {
				checks["database"] = "down: " + err.Error()
				ready = false
			}
		} else {
			checks["database"] = "not_initialized"
			ready = false
		}

		for i, fn := range deps.Ready {
			if err := fn(ctx); err != nil {
				checks[fmt.Sprintf("check_%d", i)] = "down: " + err.Error()
				ready = false
			}
		}

		if !ready {
			c.JSON(http.StatusServiceUnavailable, gin.H{"status": "not_ready", "checks": checks})
			return
		}
		c.JSON(http.StatusOK, gin.H{"status": "ready", "checks": checks})
	})

	r.GET("/metrics", MetricsHandler(deps))
}

// MetricsHandler 输出 Prometheus 文本格式指标。
func MetricsHandler(deps Deps) gin.HandlerFunc {
	return func(c *gin.Context) {
		var b strings.Builder

		b.WriteString("# HELP fishdream_up 进程存活\n# TYPE fishdream_up gauge\nfishdream_up 1\n")
		b.WriteString("# HELP fishdream_uptime_seconds 进程运行时长\n# TYPE fishdream_uptime_seconds gauge\n")
		fmt.Fprintf(&b, "fishdream_uptime_seconds %.0f\n", time.Since(reg.startedAt).Seconds())

		var ms runtime.MemStats
		runtime.ReadMemStats(&ms)
		b.WriteString("# HELP fishdream_goroutines 当前 goroutine 数\n# TYPE fishdream_goroutines gauge\n")
		fmt.Fprintf(&b, "fishdream_goroutines %d\n", runtime.NumGoroutine())
		b.WriteString("# HELP fishdream_memory_alloc_bytes 已分配堆内存\n# TYPE fishdream_memory_alloc_bytes gauge\n")
		fmt.Fprintf(&b, "fishdream_memory_alloc_bytes %d\n", ms.Alloc)
		b.WriteString("# HELP fishdream_gc_total GC 次数\n# TYPE fishdream_gc_total counter\n")
		fmt.Fprintf(&b, "fishdream_gc_total %d\n", ms.NumGC)

		// 数据库连接池
		if deps.DB != nil {
			if sqlDB, err := deps.DB.DB(); err == nil {
				s := sqlDB.Stats()
				b.WriteString("# HELP fishdream_db_connections 数据库连接池状态\n# TYPE fishdream_db_connections gauge\n")
				fmt.Fprintf(&b, "fishdream_db_connections{state=\"open\"} %d\n", s.OpenConnections)
				fmt.Fprintf(&b, "fishdream_db_connections{state=\"in_use\"} %d\n", s.InUse)
				fmt.Fprintf(&b, "fishdream_db_connections{state=\"idle\"} %d\n", s.Idle)
				fmt.Fprintf(&b, "fishdream_db_connections{state=\"max_open\"} %d\n", s.MaxOpenConnections)
				b.WriteString("# HELP fishdream_db_wait_total 等待连接的次数\n# TYPE fishdream_db_wait_total counter\n")
				fmt.Fprintf(&b, "fishdream_db_wait_total %d\n", s.WaitCount)
			}
		}

		// HTTP 请求指标
		snap := reg.snapshot()
		b.WriteString("# HELP fishdream_http_requests_total HTTP 请求数\n# TYPE fishdream_http_requests_total counter\n")
		for _, item := range snap {
			fmt.Fprintf(&b, "fishdream_http_requests_total{method=\"%s\",path=\"%s\",status=\"%s\"} %d\n",
				escapeLabel(item.Key.Method), escapeLabel(item.Key.Path), escapeLabel(item.Key.Status), item.Data.Count)
		}
		b.WriteString("# HELP fishdream_http_request_duration_seconds_sum 请求耗时累计\n# TYPE fishdream_http_request_duration_seconds_sum counter\n")
		for _, item := range snap {
			fmt.Fprintf(&b, "fishdream_http_request_duration_seconds_sum{method=\"%s\",path=\"%s\",status=\"%s\"} %.6f\n",
				escapeLabel(item.Key.Method), escapeLabel(item.Key.Path), escapeLabel(item.Key.Status),
				float64(item.Data.DurationSum)/float64(time.Second))
		}
		b.WriteString("# HELP fishdream_http_request_duration_seconds_max 单次请求最大耗时\n# TYPE fishdream_http_request_duration_seconds_max gauge\n")
		for _, item := range snap {
			fmt.Fprintf(&b, "fishdream_http_request_duration_seconds_max{method=\"%s\",path=\"%s\",status=\"%s\"} %.6f\n",
				escapeLabel(item.Key.Method), escapeLabel(item.Key.Path), escapeLabel(item.Key.Status),
				float64(item.Data.DurationMax)/float64(time.Second))
		}

		c.Data(http.StatusOK, "text/plain; version=0.0.4; charset=utf-8", []byte(b.String()))
	}
}
