// Package observability 提供健康检查、Prometheus 指标与结构化访问日志。
//
// 不引入第三方依赖：指标按 Prometheus 文本格式手写输出，
// 只采集真正会被用到的少量指标，避免过早引入重型 SDK。
package observability

import (
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// 指标注册表：进程内单例，按 (method, path, status) 维度累计。
type registry struct {
	startedAt time.Time

	mu       sync.RWMutex
	requests map[metricKey]*requestMetric
}

type metricKey struct {
	Method string
	Path   string
	Status string
}

type requestMetric struct {
	count       atomic.Int64
	durationSum atomic.Int64 // 纳秒
	durationMax atomic.Int64 // 纳秒
}

var reg = &registry{
	startedAt: time.Now(),
	requests:  make(map[metricKey]*requestMetric),
}

// observe 记录一次请求。
func (r *registry) observe(method, path string, status int, d time.Duration) {
	if path == "" {
		path = "unmatched" // Gin 未匹配到路由时不暴露原始 URL，避免标签爆炸
	}
	key := metricKey{Method: method, Path: path, Status: strconv.Itoa(status)}

	r.mu.RLock()
	m, ok := r.requests[key]
	r.mu.RUnlock()
	if !ok {
		r.mu.Lock()
		if m, ok = r.requests[key]; !ok {
			m = &requestMetric{}
			r.requests[key] = m
		}
		r.mu.Unlock()
	}
	m.count.Add(1)
	m.durationSum.Add(int64(d))
	// 记录最大值（无锁 CAS 循环）
	ns := int64(d)
	for {
		cur := m.durationMax.Load()
		if ns <= cur || m.durationMax.CompareAndSwap(cur, ns) {
			break
		}
	}
}

// snapshot 返回排序后的指标快照，保证输出稳定（便于 diff 与测试）。
func (r *registry) snapshot() []struct {
	Key  metricKey
	Data requestMetricSnapshot
} {
	r.mu.RLock()
	out := make([]struct {
		Key  metricKey
		Data requestMetricSnapshot
	}, 0, len(r.requests))
	for k, v := range r.requests {
		out = append(out, struct {
			Key  metricKey
			Data requestMetricSnapshot
		}{Key: k, Data: requestMetricSnapshot{
			Count:       v.count.Load(),
			DurationSum: v.durationSum.Load(),
			DurationMax: v.durationMax.Load(),
		}})
	}
	r.mu.RUnlock()

	sort.Slice(out, func(i, j int) bool {
		a, b := out[i].Key, out[j].Key
		if a.Path != b.Path {
			return a.Path < b.Path
		}
		if a.Method != b.Method {
			return a.Method < b.Method
		}
		return a.Status < b.Status
	})
	return out
}

type requestMetricSnapshot struct {
	Count       int64
	DurationSum int64
	DurationMax int64
}

// escapeLabel 转义 Prometheus 标签值。
func escapeLabel(s string) string {
	s = strings.ReplaceAll(s, `\`, `\\`)
	s = strings.ReplaceAll(s, `"`, `\"`)
	s = strings.ReplaceAll(s, "\n", `\n`)
	return s
}
