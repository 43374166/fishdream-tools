// Package httpx 统一 HTTP 响应封装与请求参数解析。
//
// ⚠️ 兼容性红线：本包生成的 JSON 结构必须与前端既有约定完全一致。
// 前端（md2card）判定依据：
//   - 成功：body.code == 200（VITE_SERVICE_SUCCESS_CODE）
//   - 登出：HTTP 401（VITE_SERVICE_LOGOUT_CODES）
//   - 列表：从 body.rows 取数据、body.total 取总数
//
// 因此这里**不改变**任何字段名，只是把散落各处的 gin.H 收敛为可测试的函数。
package httpx

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
)

// BusinessCode 业务码（与前端 VITE_SERVICE_SUCCESS_CODE 对齐）。
const (
	CodeOK           = 200
	CodeBadRequest   = 400
	CodeUnauthorized = 401
	CodeForbidden    = 403
	CodeNotFound     = 404
	CodeServerError  = 500
	// CodeServiceUnavailable 依赖未配置（如未配置 OBS / 微信登录）
	CodeServiceUnavailable = 503
)

// Response 通用响应体。
type Response struct {
	Code int    `json:"code"`
	Msg  string `json:"msg"`
	Data any    `json:"data"`
}

// PageResponse 分页响应体（前端读 rows/total）。
type PageResponse struct {
	Code  int    `json:"code"`
	Msg   string `json:"msg"`
	Rows  any    `json:"rows"`
	Total int64  `json:"total"`
}

// OKMsg 带自定义消息的成功响应。
func OKMsg(c *gin.Context, msg string, data any) {
	c.JSON(http.StatusOK, Response{Code: CodeOK, Msg: msg, Data: data})
}

// Page 返回分页数据。
func Page(c *gin.Context, rows any, total int64) {
	c.JSON(http.StatusOK, PageResponse{Code: CodeOK, Msg: "查询成功", Rows: rows, Total: total})
}

// Fail 返回业务失败。msg 为可直接展示给用户的安全文案（不含内部错误细节）。
func Fail(c *gin.Context, code int, msg string) {
	c.JSON(http.StatusOK, Response{Code: code, Msg: msg, Data: nil})
}

// Unauthorized 返回 401（前端据此跳转登录）。
func Unauthorized(c *gin.Context, msg string) {
	c.AbortWithStatusJSON(http.StatusUnauthorized, gin.H{"code": CodeUnauthorized, "msg": msg})
}

// Forbidden 返回 403。
func Forbidden(c *gin.Context, msg string) {
	c.AbortWithStatusJSON(http.StatusForbidden, gin.H{"code": CodeForbidden, "msg": msg})
}

// PageQuery 解析后的分页参数。
type PageQuery struct {
	PageNum  int
	PageSize int
}

// Offset 计算 SQL offset，并做整型溢出保护。
func (p PageQuery) Offset() int {
	if p.PageNum < 1 {
		return 0
	}
	off := (p.PageNum - 1) * p.PageSize
	if off < 0 { // int 溢出为负
		return 0
	}
	return off
}

// ParsePage 解析 pageNum/pageSize，带默认值与硬上限（防止 pageSize=100000000 拖垮数据库）。
func ParsePage(c *gin.Context, defaultSize, maxSize int) PageQuery {
	if defaultSize <= 0 {
		defaultSize = 10
	}
	if maxSize < defaultSize {
		maxSize = defaultSize
	}
	pageNum, err := strconv.Atoi(strings.TrimSpace(c.DefaultQuery("pageNum", "1")))
	if err != nil || pageNum < 1 {
		pageNum = 1
	}
	// 页码上限：避免 (pageNum-1)*pageSize 溢出与深分页全表扫描
	const maxPageNum = 100000
	if pageNum > maxPageNum {
		pageNum = maxPageNum
	}
	pageSize, err := strconv.Atoi(strings.TrimSpace(c.DefaultQuery("pageSize", strconv.Itoa(defaultSize))))
	if err != nil || pageSize < 1 {
		pageSize = defaultSize
	}
	if pageSize > maxSize {
		pageSize = maxSize
	}
	return PageQuery{PageNum: pageNum, PageSize: pageSize}
}

// QueryInt64 读取整数 query 参数，缺省或非法时返回 def。
func QueryInt64(c *gin.Context, key string, def int64) int64 {
	v := strings.TrimSpace(c.Query(key))
	if v == "" {
		return def
	}
	n, err := strconv.ParseInt(v, 10, 64)
	if err != nil {
		return def
	}
	return n
}
