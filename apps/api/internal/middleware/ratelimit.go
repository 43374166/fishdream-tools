package middleware

import (
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/time/rate"
)

// RateLimiterOptions 限流参数。
type RateLimiterOptions struct {
	// RPS 每个来源每秒允许的请求数
	RPS rate.Limit
	// Burst 允许的突发请求数（令牌桶容量）
	Burst int
	// TTL 来源空闲多久后被回收
	TTL time.Duration
	// MaxVisitors 记录的最大来源数量，超出后强制清理，兜底防内存膨胀
	MaxVisitors int
	// KeyFunc 自定义来源标识，默认使用 ClientIP
	KeyFunc func(*gin.Context) string
	// Message 触发限流时的提示文案
	Message string
}

const (
	defaultMaxVisitors = 50000
	sweepInterval      = 512 // 每 N 次请求摊销一次过期清理
)

type visitor struct {
	limiter  *rate.Limiter
	lastSeen time.Time
}

// NewRateLimiter 返回并发安全的按来源限流中间件。
//
// 与原实现的区别：
//   - 修复数据竞争：visitor 的所有字段都在互斥锁内读写；
//   - 修复语义：每个来源一个令牌桶（原实现把「每 IP 限速」写成了永不命中的死代码）；
//   - 修复内存泄漏：不再启动永不退出的后台 goroutine，改为按请求摊销清理，
//     并对来源总数设置上限。
func NewRateLimiter(opts RateLimiterOptions) gin.HandlerFunc {
	if opts.RPS <= 0 {
		opts.RPS = rate.Limit(100)
	}
	if opts.Burst < 1 {
		opts.Burst = 1
	}
	if opts.TTL <= 0 {
		opts.TTL = 10 * time.Minute
	}
	if opts.MaxVisitors <= 0 {
		opts.MaxVisitors = defaultMaxVisitors
	}
	if opts.KeyFunc == nil {
		opts.KeyFunc = func(c *gin.Context) string { return c.ClientIP() }
	}
	if opts.Message == "" {
		opts.Message = "请求过于频繁，请稍后再试"
	}

	var (
		mu       sync.Mutex
		visitors = make(map[string]*visitor)
		count    uint64
	)

	// allow 在锁内完成取用与状态更新，保证并发安全。
	allow := func(key string) bool {
		mu.Lock()
		defer mu.Unlock()

		v, ok := visitors[key]
		if !ok {
			v = &visitor{limiter: rate.NewLimiter(opts.RPS, opts.Burst)}
			visitors[key] = v
		}
		v.lastSeen = time.Now()
		ok = v.limiter.Allow()

		// 摊销清理：无需后台 goroutine，也不会无限增长
		count++
		if count%sweepInterval == 0 || len(visitors) > opts.MaxVisitors {
			sweepLocked(visitors, opts.TTL, opts.MaxVisitors)
		}
		return ok
	}

	return func(c *gin.Context) {
		if !allow(opts.KeyFunc(c)) {
			c.Header("Retry-After", strconv.Itoa(int(1/float64(opts.RPS))+1))
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
				"code": http.StatusTooManyRequests,
				"msg":  opts.Message,
			})
			return
		}
		c.Next()
	}
}

// 登录接口专用限流器（由 cmd/server 在启动时注入配置）。
var (
	loginLimiterMu sync.RWMutex
	loginLimiter   gin.HandlerFunc
)

// ConfigureLoginRateLimit 配置登录接口限流（在注册路由前调用）。
func ConfigureLoginRateLimit(opts RateLimiterOptions) {
	if opts.Message == "" {
		opts.Message = "登录尝试过于频繁，请稍后再试"
	}
	loginLimiterMu.Lock()
	loginLimiter = NewRateLimiter(opts)
	loginLimiterMu.Unlock()
}

// LoginRateLimit 返回登录接口限流中间件；未配置时为空操作。
func LoginRateLimit() gin.HandlerFunc {
	loginLimiterMu.RLock()
	mw := loginLimiter
	loginLimiterMu.RUnlock()
	if mw == nil {
		return func(c *gin.Context) { c.Next() }
	}
	return mw
}

// sweepLocked 清理过期来源；若仍然超过上限，则整体清空兜底（调用方需持锁）。
func sweepLocked(visitors map[string]*visitor, ttl time.Duration, max int) {
	cutoff := time.Now().Add(-ttl)
	for k, v := range visitors {
		if v.lastSeen.Before(cutoff) {
			delete(visitors, k)
		}
	}
	if len(visitors) > max {
		// 极端情况（大量伪造来源）下整体重置，优先保证进程内存安全
		for k := range visitors {
			delete(visitors, k)
		}
	}
}
