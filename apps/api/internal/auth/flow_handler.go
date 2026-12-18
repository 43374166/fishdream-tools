package auth

import (
	"errors"
	"fmt"
	"log/slog"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

type FlowHandler struct {
	svc *FlowService
}

func NewFlowHandler(svc *FlowService) *FlowHandler {
	return &FlowHandler{svc: svc}
}

func (h *FlowHandler) SendRegisterCode(c *gin.Context) {
	var req SendCodeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请输入邮箱地址")
		return
	}
	if err := h.svc.SendRegistrationCode(c.Request.Context(), req.Email); err != nil {
		h.writeErr(c, err, "验证码发送失败")
		return
	}
	httpx.OKMsg(c, "验证码已发送", true)
}

func (h *FlowHandler) SendResetCode(c *gin.Context) {
	var req SendCodeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请输入用户名或邮箱")
		return
	}
	if err := h.svc.SendPasswordResetCode(c.Request.Context(), req.Account); err != nil {
		h.writeErr(c, err, "验证码发送失败")
		return
	}
	httpx.OKMsg(c, "重置验证码已发送", true)
}

func (h *FlowHandler) Register(c *gin.Context) {
	var req RegisterRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请完整填写注册信息")
		return
	}
	data, err := h.svc.Register(c.Request.Context(), req)
	if err != nil {
		h.writeErr(c, err, "注册失败")
		return
	}
	msg := "注册成功"
	if data != nil && data.GiftVipDays > 0 {
		msg = fmt.Sprintf("注册成功，已赠送 %d 天 VIP", data.GiftVipDays)
	}
	httpx.OKMsg(c, msg, data)
}

func (h *FlowHandler) ResetPassword(c *gin.Context) {
	var req ResetPasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请完整填写重置信息")
		return
	}
	if err := h.svc.ResetPassword(c.Request.Context(), req); err != nil {
		h.writeErr(c, err, "密码重置失败")
		return
	}
	httpx.OKMsg(c, "密码已重置，请重新登录", true)
}

func (h *FlowHandler) CreateQR(c *gin.Context) {
	data, err := h.svc.CreateQRSession(c.Request.Context())
	if err != nil {
		h.writeErr(c, err, "创建扫码登录会话失败")
		return
	}
	httpx.OKMsg(c, "扫码登录会话已创建", data)
}

func (h *FlowHandler) QRStatus(c *gin.Context) {
	sessionID := c.Query("sessionId")
	pollSecret := c.Query("pollSecret")
	if sessionID == "" || pollSecret == "" {
		httpx.Fail(c, httpx.CodeBadRequest, "扫码登录参数不完整")
		return
	}
	data, err := h.svc.QRStatus(c.Request.Context(), sessionID, pollSecret)
	if err != nil {
		h.writeErr(c, err, "查询扫码登录状态失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *FlowHandler) ScanQR(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录移动端")
		return
	}
	var req QRScanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "扫码会话无效")
		return
	}
	if err := h.svc.ScanQR(c.Request.Context(), userID, req.SessionID); err != nil {
		h.writeErr(c, err, "扫码失败")
		return
	}
	httpx.OKMsg(c, "已扫描，请在移动端确认登录", true)
}

func (h *FlowHandler) ConfirmQR(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录移动端")
		return
	}
	var req QRConfirmRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "扫码会话无效")
		return
	}
	if err := h.svc.ConfirmQR(c.Request.Context(), userID, req.SessionID, req.Cancel); err != nil {
		h.writeErr(c, err, "确认登录失败")
		return
	}
	msg := "已确认登录"
	if req.Cancel {
		msg = "已取消登录"
	}
	httpx.OKMsg(c, msg, true)
}

func (h *FlowHandler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrMailNotConfigured):
		httpx.Fail(c, httpx.CodeServiceUnavailable, ErrMailNotConfigured.Error())
	case errors.Is(err, ErrInvalidCode):
		httpx.Fail(c, httpx.CodeBadRequest, ErrInvalidCode.Error())
	case errors.Is(err, ErrAccountExists):
		httpx.Fail(c, httpx.CodeBadRequest, ErrAccountExists.Error())
	case errors.Is(err, ErrQRInvalid):
		httpx.Fail(c, httpx.CodeBadRequest, ErrQRInvalid.Error())
	case errors.Is(err, ErrTokenIssue):
		httpx.Fail(c, httpx.CodeServerError, ErrTokenIssue.Error())
	default:
		slog.Warn(fallback, "err", err)
		message := err.Error()
		if message == "" {
			message = fallback
		}
		httpx.Fail(c, httpx.CodeBadRequest, message)
	}
}
