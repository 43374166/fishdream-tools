package dataanalysis

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/ai"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/platform/httpx"
)

type Deps struct {
	DB        *gorm.DB
	AI        config.AIConfig
	SecretKey string
}

func RegisterRoutes(r gin.IRouter, deps Deps) {
	h := NewHandler(NewService(deps.DB, deps.AI, deps.SecretKey))
	r.POST("/api/data-analysis/analyze", h.Analyze)
}

type Handler struct{ svc *Service }

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) Analyze(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 2<<20)
	var req AnalyzeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "数据分析请求格式不正确")
		return
	}
	data, err := h.svc.Analyze(c.Request.Context(), userID, req)
	if err != nil {
		switch {
		case errors.Is(err, membership.ErrFeatureRequired):
			httpx.Fail(c, httpx.CodeForbidden, err.Error())
		case errors.Is(err, ErrInvalidInput):
			httpx.Fail(c, httpx.CodeBadRequest, err.Error())
		case errors.Is(err, ErrInvalidAI):
			httpx.Fail(c, httpx.CodeServiceUnavailable, err.Error())
		case errors.Is(err, ai.ErrProviderNotConfigured):
			httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务尚未配置，请联系管理员；本地数据分析仍可正常使用")
		case errors.Is(err, ai.ErrProviderUnavailable), strings.Contains(strings.ToLower(err.Error()), "deepseek"):
			slog.Error("AI 数据分析服务失败", "err", err)
			httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务暂时不可用，本地分析结果不受影响，请稍后重试")
		default:
			slog.Error("AI 数据分析失败", "err", err)
			httpx.Fail(c, httpx.CodeBadRequest, "AI 数据分析失败，请稍后重试")
		}
		return
	}
	httpx.OKMsg(c, "AI 深度分析完成", data)
}
