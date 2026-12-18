package markdownai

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

func (h *Handler) Assist(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req AssistRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		slog.Warn("解析 Markdown AI 请求失败", "err", err)
		httpx.Fail(c, httpx.CodeBadRequest, "AI 辅助请求格式不正确")
		return
	}
	data, err := h.svc.Assist(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err)
		return
	}
	httpx.OKMsg(c, "AI 辅助完成", data)
}

func (h *Handler) writeErr(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	case errors.Is(err, membership.ErrFeatureRequired):
		httpx.Fail(c, httpx.CodeForbidden, err.Error())
	case errors.Is(err, ai.ErrProviderNotConfigured):
		httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务尚未配置，请联系管理员")
	case errors.Is(err, ai.ErrProviderUnavailable), strings.Contains(strings.ToLower(err.Error()), "deepseek"):
		slog.Error("Markdown AI 服务请求失败", "err", err)
		httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务暂时不可用，请稍后重试")
	default:
		message := strings.TrimSpace(err.Error())
		if message == "" {
			message = "AI 辅助失败，请稍后重试"
		}
		slog.Error("AI 辅助 Markdown 失败", "err", err)
		httpx.Fail(c, httpx.CodeBadRequest, truncateRunes(message, 500))
	}
}
