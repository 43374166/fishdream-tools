package machine

import (
	"errors"
	"log/slog"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

// Handler 机台 HTTP 层。
type Handler struct {
	svc *Service
}

// NewHandler 创建机台处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// List 机台列表（37 台）。
// @Router /machine/get-machines [get]
func (h *Handler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	rows, err := h.svc.List(c.Request.Context(), userID)
	if err != nil {
		slog.Error("查询机台列表失败", "user_id", userID, "err", err)
		httpx.Fail(c, httpx.CodeServerError, "查询机台列表失败")
		return
	}
	httpx.Page(c, rows, int64(len(rows)))
}

// Start 开机（可同时派单、分配员工）。
// @Router /machine/start [post]
func (h *Handler) Start(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	var body struct {
		ID          *uint  `json:"id"`
		OrderID     *uint  `json:"orderId"`
		EmployeeIDs string `json:"employeeIds"`
		Remark      string `json:"remark"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || body.ID == nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	m, err := h.svc.Start(c.Request.Context(), userID, StartInput{
		ID: *body.ID, OrderID: body.OrderID, EmployeeIDs: body.EmployeeIDs, Remark: body.Remark,
	})
	if err != nil {
		h.writeErr(c, err, "开机失败")
		return
	}
	httpx.OKMsg(c, "开机成功", m)
}

// AssignOrder 给机台派单/换单。
// @Router /machine/assign-order [post]
func (h *Handler) AssignOrder(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	var body struct {
		ID      *uint `json:"id"`
		OrderID *uint `json:"orderId"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || body.ID == nil || body.OrderID == nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	m, err := h.svc.AssignOrder(c.Request.Context(), userID, AssignOrderInput{
		ID: *body.ID, OrderID: *body.OrderID,
	})
	if err != nil {
		h.writeErr(c, err, "分派订单失败")
		return
	}
	httpx.OKMsg(c, "分派订单成功", m)
}

// AssignEmployees 给机台分配员工。
// @Router /machine/assign-employees [post]
func (h *Handler) AssignEmployees(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	var body struct {
		ID          *uint  `json:"id"`
		EmployeeIDs string `json:"employeeIds"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || body.ID == nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	m, err := h.svc.AssignEmployees(c.Request.Context(), userID, AssignEmployeesInput{
		ID: *body.ID, EmployeeIDs: body.EmployeeIDs,
	})
	if err != nil {
		h.writeErr(c, err, "分配员工失败")
		return
	}
	httpx.OKMsg(c, "分配员工成功", m)
}

// UpdateStatus 变更机台状态。
// @Router /machine/update-status [put]
func (h *Handler) UpdateStatus(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	var body struct {
		ID     *uint  `json:"id"`
		Status string `json:"status"`
		Note   string `json:"note"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || body.ID == nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	m, err := h.svc.UpdateStatus(c.Request.Context(), userID, UpdateStatusInput{
		ID: *body.ID, Status: body.Status, Note: body.Note,
	})
	if err != nil {
		h.writeErr(c, err, "状态更新失败")
		return
	}
	httpx.OKMsg(c, "状态更新成功", m)
}

func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, "机台不存在")
	case errors.Is(err, ErrMissingID):
		httpx.Fail(c, httpx.CodeBadRequest, "缺少机台ID")
	case errors.Is(err, ErrInvalidStatus):
		httpx.Fail(c, httpx.CodeBadRequest, "无效的机台状态")
	case errors.Is(err, ErrOrderNotFound):
		httpx.Fail(c, httpx.CodeBadRequest, "订单不存在或不属于当前用户")
	case errors.Is(err, ErrInvalidEmployeeIDs):
		httpx.Fail(c, httpx.CodeBadRequest, "分配的员工不存在，请刷新人员列表后重试")
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, strings.TrimPrefix(err.Error(), ErrInvalidInput.Error()+": "))
	default:
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
	}
}
