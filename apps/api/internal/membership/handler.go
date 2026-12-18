package membership

import (
	"strconv"
	"strings"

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

func (h *Handler) Status(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	data, err := h.svc.Status(c.Request.Context(), userID)
	if err != nil {
		httpx.Fail(c, httpx.CodeServerError, "加载会员状态失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) PublicInfo(c *gin.Context) {
	data, err := h.svc.PublicInfo(c.Request.Context())
	if err != nil {
		httpx.Fail(c, httpx.CodeServerError, "加载新用户权益失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) GetSettings(c *gin.Context) {
	data, err := h.svc.Settings(c.Request.Context())
	if err != nil {
		httpx.Fail(c, httpx.CodeServerError, "加载会员功能配置失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) SaveSettings(c *gin.Context) {
	var req FeatureSettings
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "会员功能配置参数错误")
		return
	}
	updatedBy := "admin"
	if principal, ok := middleware.GetPrincipal(c); ok && principal.Username != "" {
		updatedBy = principal.Username
	}
	data, err := h.svc.SaveSettings(c.Request.Context(), req, updatedBy)
	if err != nil {
		httpx.Fail(c, httpx.CodeServerError, "保存会员功能配置失败")
		return
	}
	httpx.OKMsg(c, "会员功能配置已保存", data)
}

func (h *Handler) ListUsers(c *gin.Context) {
	page := httpx.ParsePage(c, 12, 100)
	memberOnly := strings.TrimSpace(c.Query("filter")) == "member"
	rows, total, err := h.svc.ListUsers(
		c.Request.Context(),
		strings.TrimSpace(c.Query("keyword")),
		memberOnly,
		page.PageNum,
		page.PageSize,
	)
	if err != nil {
		httpx.Fail(c, httpx.CodeServerError, "加载会员用户失败")
		return
	}
	httpx.Page(c, rows, total)
}

func (h *Handler) Grant(c *gin.Context) {
	userID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || userID <= 0 {
		httpx.Fail(c, httpx.CodeBadRequest, "用户 ID 非法")
		return
	}
	var req GrantRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "会员参数不完整")
		return
	}
	grantedBy := "admin"
	if principal, ok := middleware.GetPrincipal(c); ok && principal.Username != "" {
		grantedBy = principal.Username
	}
	item, err := h.svc.Grant(c.Request.Context(), userID, req, grantedBy)
	if err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
		return
	}
	httpx.OKMsg(c, "会员已开通", item)
}

func (h *Handler) Revoke(c *gin.Context) {
	userID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || userID <= 0 {
		httpx.Fail(c, httpx.CodeBadRequest, "用户 ID 非法")
		return
	}
	if err := h.svc.Revoke(c.Request.Context(), userID); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
		return
	}
	httpx.OKMsg(c, "会员已取消", true)
}
