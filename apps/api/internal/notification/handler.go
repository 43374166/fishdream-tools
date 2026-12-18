package notification

import (
	"errors"
	"log/slog"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

// Handler 通知 HTTP 层：只做参数解析与响应封装，不出现 SQL。
//
// 响应形状是前端契约（md2card/src/api/System/notification.ts）：
//   - 列表：{"code":200,"msg":...,"rows":[...],"total":N}
//   - 未读数：{"code":200,"msg":...,"data":{"count":N}}
//   - 写操作：{"code":200,"msg":...}
//   - 失败：HTTP 200 + 业务码（400/404/500），前端按 body.code 判定成功与否
type Handler struct {
	svc *Service
}

// NewHandler 创建通知 HTTP 处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// List 当前用户的通知列表。
// @Router /system/my-notifications [get]
func (h *Handler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}

	page := httpx.ParsePage(c, 10, maxBatchIDs)
	q := ListQuery{
		PageNum:  page.PageNum,
		PageSize: page.PageSize,
		Type:     c.Query("type"),
		Keyword:  c.Query("keyword"),
	}
	// isRead：缺省 / all 表示不过滤，其余只接受 0 和 1
	if raw := strings.TrimSpace(c.Query("isRead")); raw != "" && !strings.EqualFold(raw, "all") {
		if v, err := strconv.Atoi(raw); err == nil && (v == 0 || v == 1) {
			q.IsRead = &v
		}
	}

	res, err := h.svc.List(c.Request.Context(), int64(userID), q)
	if err != nil {
		slog.Error("查询通知列表失败", "err", err)
		httpx.Fail(c, httpx.CodeServerError, "查询通知列表失败")
		return
	}
	httpx.Page(c, res.Rows, res.Total)
}

// UnreadCount 当前用户未读数。
// @Router /system/my-notifications/unread-count [get]
func (h *Handler) UnreadCount(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	count, err := h.svc.UnreadCount(c.Request.Context(), int64(userID))
	if err != nil {
		slog.Error("查询通知未读数失败", "err", err)
		httpx.Fail(c, httpx.CodeServerError, "查询未读数失败")
		return
	}
	httpx.OKMsg(c, "获取未读数成功", gin.H{"count": count})
}

// MarkRead 批量标记已读。
// @Router /system/my-notifications/read [post]
func (h *Handler) MarkRead(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	ids, ok := bindIDs(c)
	if !ok {
		return
	}
	if err := h.svc.MarkRead(c.Request.Context(), int64(userID), ids); err != nil {
		h.writeErr(c, err, "标记已读失败")
		return
	}
	httpx.OKMsg(c, "标记已读成功", nil)
}

// MarkAllRead 全部标记已读。
// @Router /system/my-notifications/read-all [post]
func (h *Handler) MarkAllRead(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	if err := h.svc.MarkAllRead(c.Request.Context(), int64(userID)); err != nil {
		h.writeErr(c, err, "全部标记已读失败")
		return
	}
	httpx.OKMsg(c, "全部标记已读成功", nil)
}

// Hide 批量隐藏（清空所选）。
// @Router /system/my-notifications/hide [post]
func (h *Handler) Hide(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	ids, ok := bindIDs(c)
	if !ok {
		return
	}
	if err := h.svc.Hide(c.Request.Context(), int64(userID), ids); err != nil {
		h.writeErr(c, err, "清空通知失败")
		return
	}
	httpx.OKMsg(c, "已清空所选通知", nil)
}

// HideAll 清空当前用户的通知。
// @Router /system/my-notifications/hide-all [post]
func (h *Handler) HideAll(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	if err := h.svc.HideAll(c.Request.Context(), int64(userID)); err != nil {
		h.writeErr(c, err, "清空通知失败")
		return
	}
	httpx.OKMsg(c, "已清空全部通知", nil)
}

// Create 后台手动发布通知（系统公告）。
// @Router /system/notifications [post]
func (h *Handler) Create(c *gin.Context) {
	var req CreateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}

	var publisherID int64
	publisher := "system"
	if p, ok := middleware.GetPrincipal(c); ok {
		publisherID = int64(p.UserID)
		publisher = p.Username
	}

	created, err := h.svc.Create(c.Request.Context(), req, publisherID, publisher)
	if err != nil {
		h.writeErr(c, err, "发布通知失败")
		return
	}
	httpx.OKMsg(c, "发布通知成功", created)
}

// Delete 删除一条通知。
// @Router /system/notifications/{id} [delete]
func (h *Handler) Delete(c *gin.Context) {
	id, err := strconv.ParseInt(strings.TrimSpace(c.Param("id")), 10, 64)
	if err != nil || id <= 0 {
		httpx.Fail(c, httpx.CodeBadRequest, "通知ID不合法")
		return
	}
	if err := h.svc.Delete(c.Request.Context(), id); err != nil {
		h.writeErr(c, err, "删除通知失败")
		return
	}
	httpx.OKMsg(c, "删除通知成功", nil)
}

// bindIDs 解析 {"ids":[...]} 请求体，失败时已经写好响应。
func bindIDs(c *gin.Context) ([]int64, bool) {
	var req IDsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return nil, false
	}
	return req.IDs, true
}

// writeErr 把领域错误映射为业务码。
func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, err.Error())
	default:
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
	}
}
