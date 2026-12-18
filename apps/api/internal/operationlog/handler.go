package operationlog

import (
	"errors"
	"log/slog"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/platform/httpx"
)

// Handler 操作日志 HTTP 层：只做参数解析与响应封装。
//
// 响应形状与其它后台模块一致：
//   - 列表：{"code":200,"msg":...,"rows":[...],"total":N}
//   - 详情：{"code":200,"msg":...,"data":{...}}
//   - 写操作：{"code":200,"msg":...}
type Handler struct {
	svc *Service
}

// NewHandler 创建操作日志 HTTP 处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// List 分页查询操作日志。
// @Router /system/operation-log/list [get]
func (h *Handler) List(c *gin.Context) {
	page := httpx.ParsePage(c, 10, 100)

	q := ListQuery{
		PageNum:   page.PageNum,
		PageSize:  page.PageSize,
		Keyword:   c.Query("keyword"),
		Username:  c.Query("username"),
		Module:    c.Query("module"),
		Action:    c.Query("action"),
		StartTime: c.Query("startTime"),
		EndTime:   c.Query("endTime"),
	}
	if raw := strings.TrimSpace(c.Query("status")); raw != "" && !strings.EqualFold(raw, "all") {
		if v, err := strconv.Atoi(raw); err == nil && (v == 0 || v == 1) {
			s := int8(v)
			q.Status = &s
		}
	}

	res, err := h.svc.List(c.Request.Context(), q)
	if err != nil {
		slog.Error("查询操作日志失败", "err", err)
		httpx.Fail(c, httpx.CodeServerError, "查询操作日志失败")
		return
	}
	httpx.Page(c, res.Rows, res.Total)
}

// Detail 查询单条日志。
// @Router /system/operation-log/{id} [get]
func (h *Handler) Detail(c *gin.Context) {
	id, err := strconv.ParseInt(strings.TrimSpace(c.Param("id")), 10, 64)
	if err != nil || id <= 0 {
		httpx.Fail(c, httpx.CodeBadRequest, "日志ID不合法")
		return
	}
	entry, err := h.svc.Detail(c.Request.Context(), id)
	if err != nil {
		h.writeErr(c, err, "查询日志详情失败")
		return
	}
	httpx.OKMsg(c, "查询成功", entry)
}

// Delete 批量删除日志。
// @Router /system/operation-log/delete [post]
func (h *Handler) Delete(c *gin.Context) {
	var req IDsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	affected, err := h.svc.Delete(c.Request.Context(), req.IDs)
	if err != nil {
		h.writeErr(c, err, "删除日志失败")
		return
	}
	httpx.OKMsg(c, "删除成功", gin.H{"deleted": affected})
}

// Clear 清空日志（body.before 可选，只删该时间之前的记录）。
// @Router /system/operation-log/clear [post]
func (h *Handler) Clear(c *gin.Context) {
	var req struct {
		Before string `json:"before"`
	}
	// 允许空 body：等价于清空全部
	if c.Request.ContentLength > 0 {
		if err := c.ShouldBindJSON(&req); err != nil {
			httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
			return
		}
	}
	affected, err := h.svc.Clear(c.Request.Context(), req.Before)
	if err != nil {
		h.writeErr(c, err, "清空日志失败")
		return
	}
	httpx.OKMsg(c, "清空成功", gin.H{"deleted": affected})
}

// writeErr 把领域错误映射为业务码。
func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, "日志不存在")
	default:
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
	}
}
