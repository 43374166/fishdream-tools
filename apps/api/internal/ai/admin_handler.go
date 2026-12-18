package ai

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

type AdminHandler struct {
	settings *SettingsService
}

func NewAdminHandler(settings *SettingsService) *AdminHandler {
	return &AdminHandler{settings: settings}
}

func (h *AdminHandler) GetSettings(c *gin.Context) {
	view, err := h.settings.View(c.Request.Context())
	if err != nil {
		httpx.Fail(c, httpx.CodeServerError, "读取 AI 配置失败")
		return
	}
	httpx.OKMsg(c, "查询成功", view)
}

func (h *AdminHandler) SaveSettings(c *gin.Context) {
	var req UpdateSettingsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "配置参数不完整")
		return
	}
	updatedBy := "admin"
	if principal, ok := middleware.GetPrincipal(c); ok && strings.TrimSpace(principal.Username) != "" {
		updatedBy = principal.Username
	} else if userID, ok := middleware.GetUserID(c); ok {
		updatedBy = strconv.Itoa(userID)
	}
	view, err := h.settings.Save(c.Request.Context(), req, updatedBy)
	if err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
		return
	}
	httpx.OKMsg(c, "AI 配置已保存", view)
}

func (h *AdminHandler) TestConnection(c *gin.Context) {
	effective, err := h.settings.Runtime(c.Request.Context())
	if err != nil {
		httpx.Fail(c, httpx.CodeServerError, err.Error())
		return
	}
	if !effective.Config.Enabled() {
		httpx.Fail(c, httpx.CodeServiceUnavailable, "请先配置 DeepSeek API Key")
		return
	}
	client := NewDeepSeekClient(effective.Config)
	ctx, cancel := context.WithTimeout(c.Request.Context(), 30*time.Second)
	defer cancel()
	started := time.Now()
	content, usage, err := client.ChatJSON(
		ctx,
		"你是连接测试助手。只输出合法 JSON 对象，不要输出任何其他内容。",
		`请只返回 {"ok":true}。`,
		32,
	)
	if err != nil {
		httpx.Fail(c, httpx.CodeServiceUnavailable, safeTestError(err))
		return
	}
	if strings.TrimSpace(content) == "" {
		httpx.Fail(c, httpx.CodeServiceUnavailable, "DeepSeek 未返回有效内容")
		return
	}
	httpx.OKMsg(c, "DeepSeek 连接成功", gin.H{
		"model":            effective.Config.DeepSeekModel,
		"latencyMs":        time.Since(started).Milliseconds(),
		"promptTokens":     usage.PromptTokens,
		"completionTokens": usage.CompletionTokens,
	})
}

func safeTestError(err error) string {
	if errors.Is(err, ErrProviderNotConfigured) {
		return ErrProviderNotConfigured.Error()
	}
	message := strings.TrimSpace(err.Error())
	if len(message) > 500 {
		message = message[:500]
	}
	return fmt.Sprintf("DeepSeek 连接失败：%s", message)
}
