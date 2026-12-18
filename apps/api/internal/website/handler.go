package website

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/notification"
	"FishDreamGo/internal/platform/httpx"
)

// Handler 留言 HTTP 层：只做参数解析、来源信息读取与响应封装。
//
// 响应形状是前端契约（md2card/src/api/Website/index.ts）：
//   - 提交：{"code":200,"msg":"提交成功","data":{"id":12,"status":0}}
//   - 列表：{"code":200,"msg":"查询成功","rows":[...],"total":N}
//   - 详情：{"code":200,"msg":"查询成功","data":{...}}
//   - 更新：{"code":200,"msg":"更新成功","data":null}
//   - 删除：{"code":200,"msg":"删除成功"}
//   - 失败：HTTP 200 + 业务码（400/404/429/500），前端按 body.code 判定成功与否
type Handler struct {
	svc *Service
	// notifier 站内通知投递器；为 nil 时静默跳过
	notifier *notification.Service
}

// NewHandler 创建留言 HTTP 处理器。
func NewHandler(svc *Service, notifier *notification.Service) *Handler {
	return &Handler{svc: svc, notifier: notifier}
}

// Submit 官网联系表单提交（公开接口，无需登录）。
// @Router /website/contact [post]
func (h *Handler) Submit(c *gin.Context) {
	var params SubmitParams
	if err := c.ShouldBindJSON(&params); err != nil {
		// 公开接口：不回显绑定错误细节，避免暴露内部结构
		httpx.Fail(c, httpx.CodeBadRequest, "提交内容格式不正确")
		return
	}

	res, err := h.svc.Submit(c.Request.Context(), SubmitInput{
		Name:        params.Name,
		Phone:       params.Phone,
		Company:     params.Company,
		DemandTypes: params.DemandTypes,
		Message:     params.Message,
		Source:      params.Source,
		PageURL:     params.PageURL,
		IP:          c.ClientIP(),
		UserAgent:   c.Request.UserAgent(),
		Honeypot:    params.Website,
	})
	if err != nil {
		h.writeErr(c, err, "提交留言失败")
		return
	}

	// 站内通知：让后台在「消息通知」里立刻看到新留言。
	// 通知失败不能影响留言提交本身，因此只记日志、不改响应。
	if h.notifier != nil && res.ID > 0 {
		if _, err := h.notifier.Publish(c.Request.Context(), notification.PublishInput{
			Title:   "收到新的留言反馈",
			Content: "收到一条新的留言，请前往后台「反馈意见」查看并处理。",
			Type:    notification.TypeWebsite,
			Level:   notification.LevelInfo,
			BizType: "website_message",
			BizID:   strconv.FormatUint(uint64(res.ID), 10),
			Link:    "/website/message",
		}); err != nil {
			slog.Warn("投递留言通知失败", "id", res.ID, "err", err)
		}
	}

	httpx.OKMsg(c, "提交成功，我们会尽快与您联系", res)
}

// SubmitFeedback 处理工具内已登录用户提交的反馈意见。
func (h *Handler) SubmitFeedback(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok || userID <= 0 {
		httpx.Unauthorized(c, "请先登录后再提交反馈")
		return
	}
	var params FeedbackSubmitParams
	if err := c.ShouldBindJSON(&params); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "反馈内容格式不正确")
		return
	}
	username := ""
	if principal, ok := middleware.GetPrincipal(c); ok && principal != nil {
		username = principal.Username
	}
	res, err := h.svc.SubmitFeedback(c.Request.Context(), FeedbackInput{
		UserID:    int64(userID),
		Username:  username,
		Type:      params.Type,
		Message:   params.Message,
		Contact:   params.Contact,
		PageURL:   params.PageURL,
		Source:    feedbackSource,
		IP:        c.ClientIP(),
		UserAgent: c.Request.UserAgent(),
		Honeypot:  params.Website,
	})
	if err != nil {
		h.writeErr(c, err, "提交反馈失败")
		return
	}
	if h.notifier != nil && res.ID > 0 {
		feedbackType := strings.TrimSpace(params.Type)
		if feedbackType == "" {
			feedbackType = "其他"
		}
		if _, err := h.notifier.Publish(c.Request.Context(), notification.PublishInput{
			Title:   "收到新的反馈意见",
			Content: fmt.Sprintf("收到一条新的「%s」反馈，请前往后台「反馈意见」查看并处理。", clipText(feedbackType, 20)),
			Type:    notification.TypeWebsite,
			Level:   notification.LevelInfo,
			BizType: "user_feedback",
			BizID:   strconv.FormatUint(uint64(res.ID), 10),
			Link:    "/website/message",
		}); err != nil {
			slog.Warn("投递反馈通知失败", "id", res.ID, "err", err)
		}
	}
	httpx.OKMsg(c, "反馈提交成功，感谢您的建议", res)
}

// clipText 截断文本到指定字符数，超出部分用省略号代替。
func clipText(s string, limit int) string {
	runes := []rune(strings.TrimSpace(s))
	if len(runes) <= limit {
		return string(runes)
	}
	return string(runes[:limit]) + "…"
}

// List 后台分页查询留言
// @Router /website/message/list [get]
func (h *Handler) List(c *gin.Context) {
	page := httpx.ParsePage(c, 10, 200)

	var status *int
	if raw := strings.TrimSpace(c.Query("status")); raw != "" && !strings.EqualFold(raw, "all") {
		if v, err := strconv.Atoi(raw); err == nil && IsValidStatus(v) {
			status = &v
		}
	}

	res, err := h.svc.List(c.Request.Context(), ListQuery{
		PageNum:  page.PageNum,
		PageSize: page.PageSize,
		Keyword:  c.Query("keyword"),
		Status:   status,
	})
	if err != nil {
		slog.Error("查询反馈列表失败", "err", err)
		httpx.Fail(c, httpx.CodeServerError, "查询反馈失败")
		return
	}

	httpx.Page(c, res.Rows, res.Total)
}

// Detail 查询单条留言
// @Router /website/message/{id} [get]
func (h *Handler) Detail(c *gin.Context) {
	msg, err := h.svc.Detail(c.Request.Context(), c.Param("id"))
	if err != nil {
		h.writeErr(c, err, "查询反馈失败")
		return
	}
	httpx.OKMsg(c, "查询成功", msg)
}

// UpdateStatus 更新处理状态与跟进备注
// @Router /website/message/{id}/status [put]
func (h *Handler) UpdateStatus(c *gin.Context) {
	var params UpdateStatusParams
	if err := c.ShouldBindJSON(&params); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数绑定失败")
		return
	}

	if err := h.svc.UpdateStatus(c.Request.Context(), c.Param("id"), params); err != nil {
		h.writeErr(c, err, "更新反馈状态失败")
		return
	}
	httpx.OKMsg(c, "更新成功", nil)
}

// Delete 删除留言
// @Router /website/message/{id} [delete]
func (h *Handler) Delete(c *gin.Context) {
	if err := h.svc.Delete(c.Request.Context(), c.Param("id")); err != nil {
		h.writeErr(c, err, "删除反馈失败")
		return
	}
	// 与既有领域保持一致：成功且无数据时 body 只有 code/msg
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "删除成功"})
}

// UnreadCount 待跟进留言数量（后台角标）
// @Router /website/message/unread-count [get]
func (h *Handler) UnreadCount(c *gin.Context) {
	count, err := h.svc.UnreadCount(c.Request.Context())
	if err != nil {
		h.writeErr(c, err, "统计待处理反馈失败")
		return
	}
	httpx.OKMsg(c, "查询成功", gin.H{"count": count})
}

// writeErr 把领域错误映射为业务码（统一 HTTP 200 + code，符合前端契约）。
//
// 公开接口的注意点：除「可直接展示给用户的校验文案」外，一律不回显内部错误细节。
func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, "反馈不存在或已被删除")
	case errors.Is(err, ErrInvalidID):
		httpx.Fail(c, httpx.CodeBadRequest, "无效的ID格式")
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, domainMsg(err, ErrInvalidInput))
	case errors.Is(err, ErrTooMany):
		httpx.Fail(c, http.StatusTooManyRequests, domainMsg(err, ErrTooMany))
	case errors.Is(err, ErrSave):
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, "提交失败，请稍后再试")
	case errors.Is(err, ErrInternal):
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, "服务繁忙，请稍后再试")
	default:
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
	}
}

// domainMsg 去掉领域错误前缀，得到可直接展示的文案。
func domainMsg(err error, prefix error) string {
	return strings.TrimPrefix(err.Error(), prefix.Error()+": ")
}
