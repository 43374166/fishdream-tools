package staff

import (
	"errors"
	"log/slog"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

// Handler 员工 HTTP 层。
type Handler struct {
	svc *Service
}

// NewHandler 创建员工处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// List 员工分页列表。
// @Router /staff/get-list [get]
func (h *Handler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	page := httpx.ParsePage(c, 20, 500)
	var status *int
	if raw := strings.TrimSpace(c.Query("status")); raw != "" {
		if v, err := strconv.Atoi(raw); err == nil && (v == 0 || v == 1) {
			status = &v
		}
	}
	res, err := h.svc.List(c.Request.Context(), ListQuery{
		UserID: userID, PageNum: page.PageNum, PageSize: page.PageSize,
		Keyword: c.Query("keyword"), Status: status,
	})
	if err != nil {
		slog.Error("查询员工列表失败", "user_id", userID, "err", err)
		httpx.Fail(c, httpx.CodeServerError, "查询员工列表失败")
		return
	}
	httpx.Page(c, res.Rows, res.Total)
}

// Options 在职员工下拉数据。
// @Router /staff/get-options [get]
func (h *Handler) Options(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	rows, err := h.svc.Options(c.Request.Context(), userID)
	if err != nil {
		slog.Error("查询员工选项失败", "user_id", userID, "err", err)
		httpx.Fail(c, httpx.CodeServerError, "查询员工失败")
		return
	}
	httpx.OKMsg(c, "查询成功", rows)
}

// Add 新增员工。
// @Router /staff/add-staff [post]
func (h *Handler) Add(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	var in Employee
	if err := c.ShouldBindJSON(&in); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数绑定失败")
		return
	}
	created, err := h.svc.CreateWithOwner(c.Request.Context(), &in, userID)
	if err != nil {
		h.writeErr(c, err, "新增员工失败")
		return
	}
	httpx.OKMsg(c, "新增员工成功", created)
}

// Update 更新员工。
// @Router /staff/update-staff [put]
func (h *Handler) Update(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	var in Employee
	if err := c.ShouldBindJSON(&in); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数绑定失败")
		return
	}
	updated, err := h.svc.Update(c.Request.Context(), &in, userID)
	if err != nil {
		h.writeErr(c, err, "更新员工失败")
		return
	}
	httpx.OKMsg(c, "更新员工成功", updated)
}

// Delete 删除员工（DELETE + body {id}）。
// @Router /staff/delete-staff [delete]
func (h *Handler) Delete(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	var body struct {
		ID *uint `json:"id"`
	}
	if err := c.ShouldBindJSON(&body); err != nil || body.ID == nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	if err := h.svc.Delete(c.Request.Context(), *body.ID, userID); err != nil {
		h.writeErr(c, err, "删除员工失败")
		return
	}
	httpx.OKMsg(c, "删除成功", gin.H{"id": *body.ID})
}

func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, "员工不存在")
	case errors.Is(err, ErrMissingID):
		httpx.Fail(c, httpx.CodeBadRequest, "缺少员工ID")
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, strings.TrimPrefix(err.Error(), ErrInvalidInput.Error()+": "))
	default:
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
	}
}
