package contract

import (
	"errors"
	"log/slog"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/ai"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	page := httpx.ParsePage(c, 20, 100)
	rows, total, err := h.svc.List(
		c.Request.Context(),
		userID,
		page.PageNum,
		page.PageSize,
		strings.TrimSpace(c.Query("status")),
		c.Query("keyword"),
	)
	if err != nil {
		h.writeErr(c, err, "查询合同列表失败")
		return
	}
	httpx.Page(c, rows, total)
}

func (h *Handler) Stats(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	data, err := h.svc.Stats(c.Request.Context(), userID)
	if err != nil {
		h.writeErr(c, err, "查询合同统计失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) Detail(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	id, ok := h.parseID(c)
	if !ok {
		return
	}
	data, err := h.svc.Get(c.Request.Context(), userID, id)
	if err != nil {
		h.writeErr(c, err, "加载合同失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) Create(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req SaveRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "合同内容格式不正确")
		return
	}
	data, err := h.svc.Create(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "创建合同失败")
		return
	}
	httpx.OKMsg(c, "合同已创建", data)
}

func (h *Handler) Update(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	id, ok := h.parseID(c)
	if !ok {
		return
	}
	var req SaveRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "合同内容格式不正确")
		return
	}
	data, err := h.svc.Update(c.Request.Context(), userID, id, req)
	if err != nil {
		h.writeErr(c, err, "保存合同失败")
		return
	}
	httpx.OKMsg(c, "合同已保存", data)
}

func (h *Handler) Delete(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	id, ok := h.parseID(c)
	if !ok {
		return
	}
	if err := h.svc.Delete(c.Request.Context(), userID, id); err != nil {
		h.writeErr(c, err, "删除合同失败")
		return
	}
	httpx.OKMsg(c, "合同已删除", true)
}

func (h *Handler) NormalizeFormatting(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	id, ok := h.parseID(c)
	if !ok {
		return
	}
	data, err := h.svc.NormalizeFormatting(c.Request.Context(), userID, id)
	if err != nil {
		h.writeErr(c, err, "整理合同换行失败")
		return
	}
	httpx.OKMsg(c, "合同格式已整理", data)
}

func (h *Handler) Import(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req ImportRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请选择需要导入的合同文件")
		return
	}
	data, err := h.svc.Import(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "导入合同失败")
		return
	}
	httpx.OKMsg(c, "合同文件已转换为可编辑合同", data)
}

func (h *Handler) GenerateDraft(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req AIDraftRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "起草要求格式不正确")
		return
	}
	data, err := h.svc.GenerateDraft(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "AI 起草合同失败")
		return
	}
	httpx.OKMsg(c, "AI 已生成合同草稿", data)
}

func (h *Handler) parseID(c *gin.Context) (uint, bool) {
	value, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || value == 0 {
		httpx.Fail(c, httpx.CodeBadRequest, "合同 ID 非法")
		return 0, false
	}
	return uint(value), true
}

func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, ErrNotFound.Error())
	case errors.Is(err, ErrVersionConflict):
		httpx.Fail(c, httpx.CodeBadRequest, ErrVersionConflict.Error())
	case errors.Is(err, ErrInvalidInput), errors.Is(err, ErrOCRRequired):
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	case errors.Is(err, ai.ErrProviderNotConfigured):
		httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务尚未配置，请联系管理员")
	case errors.Is(err, membership.ErrFeatureRequired):
		httpx.Fail(c, httpx.CodeForbidden, err.Error())
	case errors.Is(err, ai.ErrProviderUnavailable), strings.Contains(strings.ToLower(err.Error()), "deepseek"):
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务暂时不可用，请稍后重试")
	default:
		message := strings.TrimSpace(err.Error())
		if message == "" {
			message = fallback
		}
		if len(message) > 500 {
			message = message[:500]
		}
		if strings.Contains(message, "不存在") || strings.Contains(message, "无权") {
			httpx.Fail(c, httpx.CodeNotFound, message)
			return
		}
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeBadRequest, message)
	}
}
