package system

import (
	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/platform/httpx"
)

// ListAdminUsers 软件用户管理列表（GET /system/admin/users）。
func (h *Handler) ListAdminUsers(c *gin.Context) {
	page := httpx.ParsePage(c, 12, 100)
	result, err := h.svc.ListAdminUsers(c.Request.Context(), AdminUsersQuery{
		PageNum:    page.PageNum,
		PageSize:   page.PageSize,
		Keyword:    c.Query("keyword"),
		Status:     int(httpx.QueryInt64(c, "status", -1)),
		Membership: c.Query("membership"),
	})
	if err != nil {
		h.writeErr(c, err, "用户不存在", "查询软件用户失败")
		return
	}
	httpx.OKMsg(c, "查询成功", result)
}

type adminUserStatusRequest struct {
	Status *FlexInt8 `json:"status"`
}

// GetAdminUserDetail 查询单个软件用户详情（GET /system/admin/users/{id}）。
func (h *Handler) GetAdminUserDetail(c *gin.Context) {
	userID, ok := idParam(c, "id", "用户ID")
	if !ok {
		return
	}
	detail, err := h.svc.GetAdminUserDetail(c.Request.Context(), userID)
	if err != nil {
		h.writeErr(c, err, "用户不存在", "查询用户详情失败")
		return
	}
	httpx.OKMsg(c, "查询成功", detail)
}

// UpdateAdminUserStatus 启用或停用用户（PUT /system/admin/users/{id}/status）。
func (h *Handler) UpdateAdminUserStatus(c *gin.Context) {
	op, ok := operatorOf(c)
	if !ok {
		return
	}
	userID, ok := idParam(c, "id", "用户ID")
	if !ok {
		return
	}
	var req adminUserStatusRequest
	if err := c.ShouldBindJSON(&req); err != nil || req.Status == nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请选择用户状态")
		return
	}
	detail, err := h.svc.UpdateAdminUserStatus(
		c.Request.Context(),
		op.UserID,
		userID,
		req.Status.Int8(),
	)
	if err != nil {
		h.writeErr(c, err, "用户不存在", "更新用户状态失败")
		return
	}
	httpx.OKMsg(c, "用户状态已更新", detail)
}
