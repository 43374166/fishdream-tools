package ppt

import (
	"errors"
	"log/slog"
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

func (h *Handler) Extract(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req ExtractRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请选择需要解析的源文件")
		return
	}
	data, err := h.svc.Extract(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "解析源文件失败")
		return
	}
	httpx.OKMsg(c, "源内容提取完成", data)
}

func (h *Handler) Generate(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req GenerateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		slog.Warn("解析 PPT 生成请求失败", "err", err)
		httpx.Fail(c, httpx.CodeBadRequest, "PPT 生成要求格式不正确")
		return
	}
	data, err := h.svc.Generate(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "AI 生成 PPT 失败")
		return
	}
	httpx.OKMsg(c, "演示文稿已生成", data)
}

func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrInvalidInput), errors.Is(err, ErrOCRRequired):
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	case errors.Is(err, membership.ErrFeatureRequired):
		httpx.Fail(c, httpx.CodeForbidden, err.Error())
	case errors.Is(err, ai.ErrProviderNotConfigured):
		httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务尚未配置，请联系管理员")
	case errors.Is(err, ai.ErrProviderUnavailable), strings.Contains(strings.ToLower(err.Error()), "deepseek"):
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务暂时不可用，请稍后重试")
	default:
		message := strings.TrimSpace(err.Error())
		if message == "" {
			message = fallback
		}
		if strings.Contains(message, "不存在") || strings.Contains(message, "无权") {
			httpx.Fail(c, httpx.CodeNotFound, message)
			return
		}
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeBadRequest, clipText(message, 500))
	}
}
