package auth

import (
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

type QQHandler struct {
	svc      *QQOAuthService
	settings *QQSettingsService
}

func NewQQHandler(svc *QQOAuthService) *QQHandler {
	return &QQHandler{svc: svc, settings: svc.SettingsService()}
}

func (h *QQHandler) Availability(c *gin.Context) {
	data, err := h.svc.Availability(c.Request.Context())
	if err != nil {
		httpx.Fail(c, httpx.CodeServerError, "查询 QQ 登录状态失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *QQHandler) Authorize(c *gin.Context) {
	var req QQAuthorizeRequest
	if c.Request.ContentLength != 0 {
		if err := c.ShouldBindJSON(&req); err != nil {
			httpx.Fail(c, httpx.CodeBadRequest, "QQ 登录参数格式不正确")
			return
		}
	}
	data, err := h.svc.Start(c.Request.Context(), req.From)
	if err != nil {
		if errors.Is(err, ErrQQNotConfigured) {
			httpx.Fail(c, httpx.CodeServiceUnavailable, ErrQQNotConfigured.Error())
			return
		}
		slog.Error("创建 QQ 授权请求失败", "err", err)
		httpx.Fail(c, httpx.CodeServerError, "发起 QQ 登录失败，请稍后重试")
		return
	}
	httpx.OKMsg(c, "获取 QQ 授权地址成功", data)
}

func (h *QQHandler) CreateQR(c *gin.Context) {
	var req QQQRCreateRequest
	if c.Request.ContentLength != 0 {
		if err := c.ShouldBindJSON(&req); err != nil {
			httpx.Fail(c, httpx.CodeBadRequest, "QQ 扫码登录参数格式不正确")
			return
		}
	}
	data, err := h.svc.StartQR(c.Request.Context(), req.From)
	if err != nil {
		if errors.Is(err, ErrQQNotConfigured) {
			httpx.Fail(c, httpx.CodeServiceUnavailable, ErrQQNotConfigured.Error())
			return
		}
		slog.Error("创建 QQ 扫码登录会话失败", "err", err)
		httpx.Fail(c, httpx.CodeServerError, "创建 QQ 扫码登录失败，请稍后重试")
		return
	}
	httpx.OKMsg(c, "QQ 扫码登录二维码已生成", data)
}

func (h *QQHandler) QRStatus(c *gin.Context) {
	var req QQQRStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "QQ 扫码登录参数不完整")
		return
	}
	data, err := h.svc.QRStatus(
		c.Request.Context(),
		req.SessionID,
		req.PollSecret,
	)
	if err != nil {
		switch {
		case errors.Is(err, ErrQQQRInvalid):
			httpx.Fail(c, httpx.CodeBadRequest, ErrQQQRInvalid.Error())
		case errors.Is(err, ErrTokenIssue), errors.Is(err, ErrNotReady):
			httpx.Fail(c, httpx.CodeServerError, err.Error())
		default:
			slog.Error("查询 QQ 扫码登录状态失败", "err", err)
			httpx.Fail(c, httpx.CodeServerError, "查询 QQ 扫码登录状态失败")
		}
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *QQHandler) StartBind(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok || userID <= 0 {
		httpx.Unauthorized(c, "请先登录后再绑定 QQ")
		return
	}
	data, err := h.svc.StartBind(c.Request.Context(), int64(userID), "/profile?tab=account")
	if err != nil {
		switch {
		case errors.Is(err, ErrQQNotConfigured):
			httpx.Fail(c, httpx.CodeServiceUnavailable, ErrQQNotConfigured.Error())
		case errors.Is(err, ErrNotReady):
			httpx.Fail(c, httpx.CodeServerError, ErrNotReady.Error())
		default:
			slog.Error("创建 QQ 绑定授权请求失败", "err", err)
			httpx.Fail(c, httpx.CodeServerError, "发起 QQ 绑定失败，请稍后重试")
		}
		return
	}
	httpx.OKMsg(c, "获取 QQ 绑定授权地址成功", data)
}

func (h *QQHandler) Unbind(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok || userID <= 0 {
		httpx.Unauthorized(c, "请先登录后再解绑 QQ")
		return
	}
	err := h.svc.UnbindQQForUser(c.Request.Context(), int64(userID))
	if err != nil {
		switch {
		case errors.Is(err, ErrQQAutoUnbind):
			httpx.Fail(c, httpx.CodeBadRequest, ErrQQAutoUnbind.Error())
		case errors.Is(err, ErrQQAccountDisabled), errors.Is(err, ErrNotReady):
			httpx.Fail(c, httpx.CodeBadRequest, err.Error())
		default:
			slog.Error("解绑 QQ 失败", "err", err)
			httpx.Fail(c, httpx.CodeServerError, "解绑 QQ 失败，请稍后重试")
		}
		return
	}
	httpx.OKMsg(c, "QQ 已解绑", true)
}

func (h *QQHandler) Callback(c *gin.Context) {
	ctx := c.Request.Context()
	runtime, err := h.settings.Runtime(ctx)
	if err != nil {
		slog.Error("读取 QQ 登录配置失败", "err", err)
		redirectQQLoginError(c, nil, "server")
		return
	}
	if !runtime.Ready() {
		redirectQQLoginError(c, runtime, "config")
		return
	}
	state := strings.TrimSpace(c.Query("state"))
	if strings.TrimSpace(c.Query("error")) != "" {
		if state != "" {
			mode, isQR, cancelErr := h.svc.CancelAuthorization(ctx, state, "cancelled")
			if cancelErr != nil {
				slog.Warn("取消 QQ 授权会话失败", "err", cancelErr)
			}
			if mode == qqStateModeBind {
				redirectQQBindResult(c, runtime, "failed", "cancelled")
				return
			}
			if isQR {
				redirectQQQRResult(c, runtime, "cancelled", "cancelled")
				return
			}
		}
		redirectQQLoginError(c, runtime, "cancelled")
		return
	}
	code := strings.TrimSpace(c.Query("code"))
	if code == "" || state == "" {
		if state != "" {
			mode, isQR, cancelErr := h.svc.CancelAuthorization(ctx, state, "state")
			if cancelErr != nil {
				slog.Warn("关闭无效 QQ 授权会话失败", "err", cancelErr)
			}
			if mode == qqStateModeBind {
				redirectQQBindResult(c, runtime, "failed", "state")
				return
			}
			if isQR {
				redirectQQQRResult(c, runtime, "failed", "state")
				return
			}
		}
		redirectQQLoginError(c, runtime, "invalid")
		return
	}
	result, err := h.svc.CompleteLogin(ctx, runtime, code, state)
	if err != nil {
		errorCode := qqCallbackErrorCode(err)
		if result != nil && result.IsBind {
			slog.Warn("QQ 绑定回调处理失败", "err", err, "code", errorCode)
			redirectQQBindResult(c, runtime, "failed", errorCode)
			return
		}
		if result != nil && result.IsQR {
			slog.Warn("QQ 扫码登录回调处理失败", "err", err, "code", errorCode)
			redirectQQQRResult(c, runtime, "failed", errorCode)
			return
		}
		slog.Warn("QQ 登录回调处理失败", "err", err, "code", errorCode)
		redirectQQLoginError(c, runtime, errorCode)
		return
	}
	if result.IsQR {
		redirectQQQRResult(c, runtime, "success", "")
		return
	}
	if result.IsBind {
		redirectQQBindResult(c, runtime, "success", "")
		return
	}
	base := strings.TrimRight(qqFrontendBase(runtime), "/")
	target := "/auth/qq/callback?ticket=" + url.QueryEscape(result.Ticket)
	if base != "" {
		target = base + target
	}
	c.Redirect(http.StatusFound, target)
}

func (h *QQHandler) Exchange(c *gin.Context) {
	var req QQExchangeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "缺少 QQ 登录凭证")
		return
	}
	data, err := h.svc.ExchangeTicket(c.Request.Context(), req.Ticket)
	if err != nil {
		switch {
		case errors.Is(err, ErrQQTicketInvalid), errors.Is(err, ErrQQAccountDisabled):
			httpx.Fail(c, httpx.CodeBadRequest, err.Error())
		default:
			slog.Error("兑换 QQ 登录凭证失败", "err", err)
			httpx.Fail(c, httpx.CodeServerError, "QQ 登录失败，请重新发起登录")
		}
		return
	}
	httpx.OKMsg(c, "QQ 登录成功", data)
}

func (h *QQHandler) GetSettings(c *gin.Context) {
	view, err := h.settings.View(c.Request.Context())
	if err != nil {
		httpx.Fail(c, httpx.CodeServerError, "读取 QQ 登录配置失败")
		return
	}
	httpx.OKMsg(c, "查询成功", view)
}

func (h *QQHandler) SaveSettings(c *gin.Context) {
	var req QQUpdateSettingsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "QQ 登录配置参数格式不正确")
		return
	}
	updatedBy := "admin"
	if principal, ok := middleware.GetPrincipal(c); ok && strings.TrimSpace(principal.Username) != "" {
		updatedBy = principal.Username
	}
	view, err := h.settings.Save(c.Request.Context(), req, updatedBy)
	if err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
		return
	}
	httpx.OKMsg(c, "QQ 登录配置已保存", view)
}

func redirectQQLoginError(
	c *gin.Context,
	runtime *QQRuntimeSettings,
	code string,
) {
	base := strings.TrimRight(qqFrontendBase(runtime), "/")
	target := "/auth/login?qq_error=" + url.QueryEscape(code)
	if base != "" {
		target = base + target
	}
	c.Redirect(http.StatusFound, target)
}

func redirectQQQRResult(
	c *gin.Context,
	runtime *QQRuntimeSettings,
	status string,
	reason string,
) {
	base := strings.TrimRight(qqFrontendBase(runtime), "/")
	query := url.Values{}
	query.Set("qr", "1")
	query.Set("status", status)
	if reason != "" {
		query.Set("reason", reason)
	}
	target := "/auth/qq/callback?" + query.Encode()
	if base != "" {
		target = base + target
	}
	c.Redirect(http.StatusFound, target)
}

func redirectQQBindResult(
	c *gin.Context,
	runtime *QQRuntimeSettings,
	status string,
	reason string,
) {
	base := strings.TrimRight(qqFrontendBase(runtime), "/")
	query := url.Values{}
	query.Set("tab", "account")
	if status == "success" {
		query.Set("qq_bind", "success")
	} else {
		if reason == "" {
			reason = "server"
		}
		query.Set("qq_bind_error", reason)
	}
	target := "/profile?" + query.Encode()
	if base != "" {
		target = base + target
	}
	c.Redirect(http.StatusFound, target)
}
