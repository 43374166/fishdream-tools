// Package logger 提供全局结构化日志（基于标准库 log/slog，零第三方依赖）。
package logger

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"FishDreamGo/internal/platform/config"
)

var (
	// closers 持有需要关闭的文件句柄
	closers []io.Closer
	mu      sync.Mutex
)

// Setup 依据配置初始化全局 logger，并返回一个清理函数（关闭日志文件）。
func Setup(cfg *config.Config) (func() error, error) {
	level, err := parseLevel(cfg.Log.Level)
	if err != nil {
		return nil, err
	}

	writers := []io.Writer{os.Stdout}
	if cfg.Log.File != "" {
		if dir := filepath.Dir(cfg.Log.File); dir != "" && dir != "." {
			if err := os.MkdirAll(dir, 0o750); err != nil {
				return nil, fmt.Errorf("创建日志目录失败: %w", err)
			}
		}
		f, err := os.OpenFile(cfg.Log.File, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o640)
		if err != nil {
			return nil, fmt.Errorf("打开日志文件失败: %w", err)
		}
		mu.Lock()
		closers = append(closers, f)
		mu.Unlock()
		writers = append(writers, f)
	}

	var out io.Writer = writers[0]
	if len(writers) > 1 {
		out = io.MultiWriter(writers...)
	}

	opts := &slog.HandlerOptions{
		Level: level,
		// 时间统一使用本地时间，便于与 MySQL 时间字段对照
		ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
			if a.Key == slog.SourceKey {
				if src, ok := a.Value.Any().(*slog.Source); ok {
					a.Value = slog.StringValue(fmt.Sprintf("%s:%d", filepath.Base(src.File), src.Line))
				}
			}
			return a
		},
	}

	var handler slog.Handler
	switch strings.ToLower(cfg.Log.Format) {
	case "json":
		handler = slog.NewJSONHandler(out, opts)
	default:
		handler = slog.NewTextHandler(out, opts)
	}

	l := slog.New(handler).With(
		slog.String("app", cfg.App.Name),
		slog.String("env", string(cfg.Env)),
	)
	slog.SetDefault(l)

	return closeAll, nil
}

func parseLevel(s string) (slog.Level, error) {
	switch strings.ToLower(strings.TrimSpace(s)) {
	case "debug":
		return slog.LevelDebug, nil
	case "", "info":
		return slog.LevelInfo, nil
	case "warn", "warning":
		return slog.LevelWarn, nil
	case "error":
		return slog.LevelError, nil
	default:
		return 0, fmt.Errorf("未知日志级别: %q", s)
	}
}

func closeAll() error {
	mu.Lock()
	defer mu.Unlock()
	var firstErr error
	for _, c := range closers {
		if err := c.Close(); err != nil && firstErr == nil {
			firstErr = err
		}
	}
	closers = nil
	return firstErr
}

// From 从 context 中取出带 request_id 的 logger；没有则返回全局 logger。
func From(ctx context.Context) *slog.Logger {
	if l, ok := ctx.Value(loggerKey{}).(*slog.Logger); ok && l != nil {
		return l
	}
	return slog.Default()
}

type loggerKey struct{}

// WithContext 把 logger 放入 context（供中间件使用）。
func WithContext(ctx context.Context, l *slog.Logger) context.Context {
	return context.WithValue(ctx, loggerKey{}, l)
}

// Err 便捷构造错误字段，避免各处写 slog.Any("err", err)。
func Err(err error) slog.Attr { return slog.Any("err", err) }
