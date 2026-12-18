package ai

import (
	"errors"
	"log/slog"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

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

func (h *Handler) Overview(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	data, err := h.svc.Overview(c.Request.Context(), userID)
	if err != nil {
		h.writeErr(c, err, "加载 AI 工作台失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) AnalyzeContract(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req ContractAnalyzeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请选择需要审查的合同文件")
		return
	}
	data, err := h.svc.AnalyzeContract(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "合同审查失败")
		return
	}
	message := "合同审计完成"
	if data.Cached {
		message = "相同合同，已返回历史审计结果"
	}
	httpx.OKMsg(c, message, data)
}

func (h *Handler) AnalyzeContractText(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req ContractTextAnalyzeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "OCR 合同文字不能为空")
		return
	}
	data, err := h.svc.AnalyzeContractText(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "合同审查失败")
		return
	}
	message := "合同审计完成"
	if data.Cached {
		message = "相同合同，已返回历史审计结果"
	}
	httpx.OKMsg(c, message, data)
}

func (h *Handler) ProcessOCR(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req OCRProcessRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "OCR 文字不能为空")
		return
	}
	data, err := h.svc.ProcessOCR(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "OCR 内容处理失败")
		return
	}
	httpx.OKMsg(c, "OCR 内容处理完成", data)
}

func (h *Handler) ListTasks(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	page := httpx.ParsePage(c, 12, 100)
	rows, total, err := h.svc.ListTasks(
		c.Request.Context(),
		userID,
		page.PageNum,
		page.PageSize,
		strings.TrimSpace(c.Query("taskType")),
		strings.TrimSpace(c.Query("status")),
		c.Query("keyword"),
	)
	if err != nil {
		h.writeErr(c, err, "查询 AI 历史记录失败")
		return
	}
	httpx.Page(c, rows, total)
}

func (h *Handler) TaskDetail(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		httpx.Fail(c, httpx.CodeBadRequest, "任务 ID 非法")
		return
	}
	data, err := h.svc.GetTask(c.Request.Context(), userID, uint(id))
	if err != nil {
		h.writeErr(c, err, "加载任务详情失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) DeleteTask(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		httpx.Fail(c, httpx.CodeBadRequest, "任务 ID 非法")
		return
	}
	if err := h.svc.DeleteTask(c.Request.Context(), userID, uint(id)); err != nil {
		h.writeErr(c, err, "删除任务失败")
		return
	}
	httpx.OKMsg(c, "任务已删除", true)
}

func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, membership.ErrFeatureRequired),
		errors.Is(err, membership.ErrAuditQuotaExceeded),
		errors.Is(err, membership.ErrHistoryRetention):
		httpx.Fail(c, httpx.CodeForbidden, err.Error())
	case errors.Is(err, ErrProviderNotConfigured):
		httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务尚未配置，请联系管理员")
	case errors.Is(err, ErrProviderUnavailable):
		slog.Error("AI 服务请求失败", "err", err)
		httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务暂时不可用，请稍后重试")
	case errors.Is(err, ErrScannedDocument):
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	case errors.Is(err, ErrUnsupportedDocument):
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	default:
		message := strings.TrimSpace(err.Error())
		if message == "" {
			message = fallback
		}
		if len(message) > 500 {
			message = message[:500]
		}
		if strings.Contains(strings.ToLower(message), "deepseek") {
			slog.Error("AI 服务请求失败", "err", err)
			httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务调用失败，请稍后重试")
			return
		}
		if strings.Contains(message, "不存在") || strings.Contains(message, "无权") {
			httpx.Fail(c, httpx.CodeNotFound, message)
			return
		}
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeBadRequest, message)
	}
}
