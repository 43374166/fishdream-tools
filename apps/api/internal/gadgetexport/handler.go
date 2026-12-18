package gadgetexport

import (
	"errors"
	"log/slog"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) Me(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	data, err := h.svc.Me(c.Request.Context(), userID)
	if err != nil {
		h.writeErr(c, err, "加载会员导出配置失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) Authorize(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req AuthorizeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "导出参数格式不正确")
		return
	}
	data, err := h.svc.Authorize(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "申请导出授权失败")
		return
	}
	message := "导出授权成功"
	if !data.Allowed {
		message = data.Message
	}
	httpx.OKMsg(c, message, data)
}

func (h *Handler) Confirm(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req ConfirmRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "导出确认参数格式不正确")
		return
	}
	data, err := h.svc.Confirm(c.Request.Context(), userID, req.Token)
	if err != nil {
		h.writeErr(c, err, "确认导出失败")
		return
	}
	httpx.OKMsg(c, "导出已确认", data)
}

func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	case errors.Is(err, ErrInvalidToken),
		errors.Is(err, ErrTokenExpired),
		errors.Is(err, ErrTokenUsed):
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	case errors.Is(err, ErrQuotaExceeded):
		httpx.Fail(c, httpx.CodeForbidden, err.Error())
	default:
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
	}
}
