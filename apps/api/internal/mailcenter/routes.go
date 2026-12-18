package mailcenter

import (
	"errors"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/platform/httpx"
)

type Deps struct {
	DB        *gorm.DB
	SMTP      config.SMTPConfig
	SecretKey string
}

func RegisterAdminRoutes(r gin.IRouter, deps Deps, mws ...gin.HandlerFunc) {
	h := NewHandler(NewService(deps.DB, deps.SMTP, deps.SecretKey))
	g := r.Group("/mail/admin", mws...)
	{
		g.GET("/settings", h.GetSettings)
		g.PUT("/settings", h.SaveSettings)
		g.POST("/test", h.SendTest)
		g.GET("/audience-counts", h.AudienceCounts)
		g.POST("/broadcast", h.Broadcast)
	}
}

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

func (h *Handler) GetSettings(c *gin.Context) {
	view, err := h.svc.View(c.Request.Context())
	if err != nil {
		httpx.Fail(c, httpx.CodeServerError, "读取 SMTP 配置失败")
		return
	}
	httpx.OKMsg(c, "查询成功", view)
}

func (h *Handler) SaveSettings(c *gin.Context) {
	var req UpdateSettingsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "SMTP 配置参数不完整")
		return
	}
	updatedBy := operatorName(c)
	view, err := h.svc.Save(c.Request.Context(), req, updatedBy)
	if err != nil {
		h.writeError(c, err)
		return
	}
	httpx.OKMsg(c, "SMTP 配置已保存", view)
}

func (h *Handler) SendTest(c *gin.Context) {
	var req TestRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请输入测试收件邮箱")
		return
	}
	result, err := h.svc.SendTest(c.Request.Context(), req.To)
	if err != nil {
		h.writeError(c, err)
		return
	}
	httpx.OKMsg(c, "测试邮件发送成功", result)
}

func (h *Handler) AudienceCounts(c *gin.Context) {
	counts, err := h.svc.AudienceCounts(c.Request.Context())
	if err != nil {
		httpx.Fail(c, httpx.CodeServerError, "统计收件人失败")
		return
	}
	httpx.OKMsg(c, "查询成功", counts)
}

func (h *Handler) Broadcast(c *gin.Context) {
	var req BroadcastRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请完整填写群发标题和通知内容")
		return
	}
	result, err := h.svc.Broadcast(c.Request.Context(), req, operatorName(c))
	if err != nil {
		h.writeError(c, err)
		return
	}
	httpx.OKMsg(c, "群发任务已完成", result)
}

func (h *Handler) writeError(c *gin.Context, err error) {
	switch {
	case errors.Is(err, ErrNotConfigured):
		httpx.Fail(c, httpx.CodeServiceUnavailable, ErrNotConfigured.Error())
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, strings.TrimPrefix(err.Error(), ErrInvalidInput.Error()+": "))
	default:
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	}
}

func operatorName(c *gin.Context) string {
	if principal, ok := middleware.GetPrincipal(c); ok && strings.TrimSpace(principal.Username) != "" {
		return principal.Username
	}
	if userID, ok := middleware.GetUserID(c); ok {
		return strconv.Itoa(userID)
	}
	return "admin"
}
