package operationlog

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/middleware"
)

// 请求体最多保留 4KB，超过部分直接截断（避免大 JSON 撑爆日志表）。
const maxBodyBytes = 4 << 10

// 超过 64KB 的请求体不读：读出来只是为了记日志，代价不成比例。
const maxCaptureBytes = 64 << 10

// 日志写队列长度：写满后丢弃新日志，绝不阻塞请求。
const queueSize = 512

// Middleware 构造操作日志中间件。
//
// 必须挂在鉴权中间件之后：只有那时上下文里才有 userId / principal。
// db 为 nil 时直接返回空中间件（本地未接数据库的单元测试场景）。
func Middleware(db *gorm.DB) gin.HandlerFunc {
	if db == nil {
		return func(c *gin.Context) { c.Next() }
	}
	w := newWriter(NewRepository(db))

	return func(c *gin.Context) {
		if !shouldRecord(c) {
			c.Next()
			return
		}

		start := time.Now()
		body := captureBody(c)
		c.Next()

		entry := &Log{
			Method:      c.Request.Method,
			Path:        c.Request.URL.Path,
			Query:       truncate(c.Request.URL.RawQuery, 500),
			IP:          c.ClientIP(),
			UserAgent:   truncate(c.Request.UserAgent(), 255),
			HTTPStatus:  c.Writer.Status(),
			DurationMs:  time.Since(start).Milliseconds(),
			RequestBody: body,
			CreateTime:  time.Now().Format(TimeLayout),
			Status:      StatusSuccess,
		}
		if entry.HTTPStatus >= http.StatusBadRequest {
			entry.Status = StatusFail
		}
		if len(c.Errors) > 0 {
			entry.ErrorMsg = truncate(c.Errors.String(), 500)
		}

		if uid, ok := middleware.GetUserID(c); ok {
			entry.UserID = int64(uid)
		}
		if p, ok := middleware.GetPrincipal(c); ok {
			entry.Username = truncate(p.Username, 64)
		}
		entry.Module = resolveModule(entry.Path)
		entry.Action = resolveAction(entry.Method, entry.Path)

		w.submit(entry)
	}
}

// shouldRecord 只记录写操作，并跳过通知已读这类高频无意义动作。
func shouldRecord(c *gin.Context) bool {
	switch c.Request.Method {
	case http.MethodPost, http.MethodPut, http.MethodPatch, http.MethodDelete:
	default:
		return false
	}
	path := c.Request.URL.Path
	if strings.HasPrefix(path, "/v1/system/my-notifications") {
		return false
	}
	if strings.HasPrefix(path, "/v1/auth/") {
		return false
	}
	return true
}

// captureBody 读取请求体（调用方仍能正常读取），并做脱敏与截断。
//
// 只处理 JSON / 表单；multipart（文件上传）与超限请求体直接跳过。
func captureBody(c *gin.Context) string {
	r := c.Request
	if r.Body == nil || r.ContentLength > maxCaptureBytes {
		return ""
	}
	ct := strings.ToLower(r.Header.Get("Content-Type"))
	if strings.HasPrefix(ct, "multipart/form-data") || r.Header.Get("Content-Encoding") != "" {
		return ""
	}

	originalBody := r.Body
	limited := io.LimitReader(originalBody, maxCaptureBytes+1)
	raw, err := io.ReadAll(limited)
	if err != nil {
		// 已读出的字节也必须放回，不能让日志采集破坏业务请求。
		r.Body = &replayReadCloser{
			Reader: io.MultiReader(bytes.NewReader(raw), originalBody),
			Closer: originalBody,
		}
		return ""
	}
	if len(raw) > maxCaptureBytes {
		// Content-Length 未知（例如 chunked）且超过日志采集上限：不记录正文，
		// 但必须把完整请求流交还给后续处理器。
		r.Body = &replayReadCloser{
			Reader: io.MultiReader(bytes.NewReader(raw), originalBody),
			Closer: originalBody,
		}
		return ""
	}
	// 把已读走的完整字节放回去，处理器照常 ShouldBindJSON。
	// 日志正文随后才截断到 maxBodyBytes，绝不能反过来截断真实请求体。
	r.Body = io.NopCloser(bytes.NewReader(raw))

	if len(raw) > maxBodyBytes {
		raw = raw[:maxBodyBytes]
	}
	if len(raw) == 0 {
		return ""
	}

	switch {
	case strings.Contains(ct, "json"):
		return sanitizeJSON(raw)
	case strings.Contains(ct, "application/x-www-form-urlencoded"):
		return sanitizeForm(raw)
	default:
		return truncate(string(raw), maxBodyBytes)
	}
}

type replayReadCloser struct {
	io.Reader
	io.Closer
}

// sanitizeJSON 解析 JSON 并对敏感字段打码；解析失败时原文截断返回。
func sanitizeJSON(raw []byte) string {
	var v any
	if err := json.Unmarshal(raw, &v); err != nil {
		return truncate(string(raw), maxBodyBytes)
	}
	maskSensitive(v)
	b, err := json.Marshal(v)
	if err != nil {
		return truncate(string(raw), maxBodyBytes)
	}
	return string(b)
}

// maskSensitive 递归给 map 里的敏感键打码。
func maskSensitive(v any) {
	switch node := v.(type) {
	case map[string]any:
		for k, val := range node {
			if isSensitiveKey(k) {
				node[k] = "***"
				continue
			}
			maskSensitive(val)
		}
	case []any:
		for _, item := range node {
			maskSensitive(item)
		}
	}
}

// sanitizeForm 对表单编码的请求体做同样的脱敏。
func sanitizeForm(raw []byte) string {
	values, err := url.ParseQuery(string(raw))
	if err != nil {
		return truncate(string(raw), maxBodyBytes)
	}
	for k := range values {
		if isSensitiveKey(k) {
			values.Set(k, "***")
		}
	}
	return truncate(values.Encode(), maxBodyBytes)
}

// isSensitiveKey 判断字段名是否需要打码（大小写不敏感）。
func isSensitiveKey(key string) bool {
	k := strings.ToLower(key)
	for _, token := range []string{"password", "passwd", "pwd", "token", "secret", "privatekey", "authorization"} {
		if strings.Contains(k, token) {
			return true
		}
	}
	return false
}

// resolveModule 从路径推导业务模块：/v1/system/user/... -> user。
func resolveModule(path string) string {
	p := strings.TrimPrefix(path, "/v1")
	segments := strings.Split(strings.Trim(p, "/"), "/")
	if len(segments) == 0 || segments[0] == "" {
		return "system"
	}
	if segments[0] != "system" || len(segments) < 2 {
		return truncate(segments[0], 32)
	}
	switch segments[1] {
	case "my-notifications", "notifications":
		return "notification"
	case "operation-log":
		return "operlog"
	default:
		return truncate(segments[1], 32)
	}
}

// resolveAction 从方法与路径推导动作类型（字典 sys_oper_action 的取值）。
func resolveAction(method, path string) string {
	switch {
	case strings.Contains(path, "/login"):
		return "login"
	case strings.Contains(path, "/status"):
		return "update"
	case strings.HasSuffix(path, "/read") || strings.Contains(path, "/read-all"):
		return "read"
	}
	switch method {
	case http.MethodPost:
		return "create"
	case http.MethodPut, http.MethodPatch:
		return "update"
	case http.MethodDelete:
		return "delete"
	default:
		return "other"
	}
}

// truncate 按字符数截断（中文按 1 个字计算）。
func truncate(s string, limit int) string {
	if limit <= 0 {
		return ""
	}
	runes := []rune(s)
	if len(runes) <= limit {
		return s
	}
	return string(runes[:limit])
}

// writer 负责把日志异步写库：单个后台协程 + 有界队列。
type writer struct {
	repo *Repository
	ch   chan *Log
}

func newWriter(repo *Repository) *writer {
	w := &writer{repo: repo, ch: make(chan *Log, queueSize)}
	go w.run()
	return w
}

func (w *writer) run() {
	for entry := range w.ch {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		if err := w.repo.Create(ctx, entry); err != nil {
			slog.Error("写入操作日志失败", "path", entry.Path, "err", err)
		}
		cancel()
	}
}

// submit 非阻塞入队；队列满时丢弃当前日志，保证请求不被日志拖慢。
func (w *writer) submit(entry *Log) {
	select {
	case w.ch <- entry:
	default:
		slog.Warn("操作日志队列已满，丢弃一条", "path", entry.Path)
	}
}
