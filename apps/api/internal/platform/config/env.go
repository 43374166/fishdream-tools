// Package config 是应用唯一的配置来源。
//
// 设计原则（12-Factor）：
//  1. 真实环境变量优先，.env 只作为本地开发的兜底（godotenv 不覆盖已存在的变量）；
//  2. 所有配置在这里集中解析并校验，业务代码禁止直接 os.Getenv；
//  3. 缺失必填项直接 fail-fast，绝不带病启动；
//  4. 日志/打印配置时必须脱敏。
package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// envGetter 抽象环境变量读取，便于测试注入。
type envGetter func(key string) (string, bool)

func osEnv(key string) (string, bool) { return os.LookupEnv(key) }

type reader struct {
	get envGetter
	err error
}

// markErr 只记录第一个错误，避免错误信息被后续覆盖。
func (r *reader) markErr(format string, args ...any) {
	if r.err == nil {
		r.err = fmt.Errorf(format, args...)
	}
}

func (r *reader) raw(keys ...string) (string, bool) {
	for _, k := range keys {
		if v, ok := r.get(k); ok && strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v), true
		}
	}
	return "", false
}

// String 读取字符串，未设置时返回 def。
func (r *reader) String(def string, keys ...string) string {
	if v, ok := r.raw(keys...); ok {
		return v
	}
	return def
}

// Required 读取必填字符串，缺失时记录错误。
func (r *reader) Required(keys ...string) string {
	if v, ok := r.raw(keys...); ok {
		return v
	}
	r.markErr("必填配置缺失: %s", strings.Join(keys, " / "))
	return ""
}

// RequiredMin 读取必填字符串并校验最小长度。
func (r *reader) RequiredMin(min int, hint string, keys ...string) string {
	v := r.Required(keys...)
	if v != "" && len(v) < min {
		r.markErr("配置 %s 长度不足（至少 %d 字节，%s）", keys[0], min, hint)
	}
	return v
}

// Int 读取整数，非法值记录错误并返回 def。
func (r *reader) Int(def int, keys ...string) int {
	v, ok := r.raw(keys...)
	if !ok {
		return def
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		r.markErr("配置 %s 不是合法整数: %q", keys[0], v)
		return def
	}
	return n
}

// Bool 读取布尔值（true/false/1/0/yes/no/on/off）。
func (r *reader) Bool(def bool, keys ...string) bool {
	v, ok := r.raw(keys...)
	if !ok {
		return def
	}
	switch strings.ToLower(v) {
	case "1", "true", "yes", "on", "y":
		return true
	case "0", "false", "no", "off", "n":
		return false
	default:
		r.markErr("配置 %s 不是合法布尔值: %q", keys[0], v)
		return def
	}
}

// Duration 读取 Go duration 语法（30s/5m/1h），也兼容纯数字（按秒）。
func (r *reader) Duration(def time.Duration, keys ...string) time.Duration {
	v, ok := r.raw(keys...)
	if !ok {
		return def
	}
	d, err := time.ParseDuration(v)
	if err != nil {
		// 兼容 "30" 这类只写数字的写法
		if n, e2 := strconv.Atoi(v); e2 == nil {
			return time.Duration(n) * time.Second
		}
		r.markErr("配置 %s 不是合法时长（示例 30s/5m/1h）: %q", keys[0], v)
		return def
	}
	return d
}

// Int64 读取 64 位整数。
func (r *reader) Int64(def int64, keys ...string) int64 {
	v, ok := r.raw(keys...)
	if !ok {
		return def
	}
	n, err := strconv.ParseInt(v, 10, 64)
	if err != nil {
		r.markErr("配置 %s 不是合法整数: %q", keys[0], v)
		return def
	}
	return n
}

// csv 读取逗号分隔列表，自动去空与去空格。
func (r *reader) csv(keys ...string) []string {
	v, ok := r.raw(keys...)
	if !ok {
		return nil
	}
	parts := strings.Split(v, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

// csvInt64 读取逗号分隔的整数列表。
func (r *reader) csvInt64(keys ...string) []int64 {
	parts := r.csv(keys...)
	out := make([]int64, 0, len(parts))
	for _, p := range parts {
		n, err := strconv.ParseInt(p, 10, 64)
		if err != nil {
			r.markErr("配置 %s 含非法整数: %q", keys[0], p)
			continue
		}
		out = append(out, n)
	}
	return out
}
