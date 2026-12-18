package user

import (
	"errors"
	"log/slog"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

// Handler 用户自助领域 HTTP 层：只做参数解析、鉴权上下文读取与响应封装。
//
// 鉴权由路由组上的 middleware.NewAuthMiddleware 统一负责（令牌缺失/无效返回
// HTTP 401，前端据此跳登录）；业务失败统一 HTTP 200 + 业务码 + msg，前端按
// code 判定成功与否（与 internal/order、internal/file 的约定一致）。
type Handler struct {
	svc *Service
}

// NewHandler 创建用户自助领域 HTTP 处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// Profile 获取用户个人信息
// @Summary 获取用户个人信息
// @Tags 用户管理
// @Security Bearer
// @Success 200 {object} httpx.Response
// @Router /api/user/profile [get]
func (h *Handler) Profile(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	// 超管身份优先取中间件算好的快照（含配置的超管角色 ID）；未启用 RBAC 时为 nil
	principal, _ := middleware.GetPrincipal(c)

	profile, err := h.svc.Profile(c.Request.Context(), ProfileQuery{UserID: userID, Principal: principal})
	if err != nil {
		h.writeErr(c, err, "查询用户信息失败")
		return
	}
	httpx.OKMsg(c, "获取用户信息成功", profile)
}

// UpdateProfile 更新用户个人信息
// @Summary 更新用户个人信息
// @Tags 用户管理
// @Security Bearer
// @Param request body UpdateProfileRequest true "更新信息"
// @Success 200 {object} httpx.Response
// @Router /api/user/profile [put]
func (h *Handler) UpdateProfile(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}

	var req UpdateProfileRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}

	if err := h.svc.UpdateProfile(c.Request.Context(), userID, req); err != nil {
		h.writeErr(c, err, "更新用户信息失败")
		return
	}
	httpx.OKMsg(c, "更新用户信息成功", nil)
}

// ChangePassword 修改密码
// @Summary 修改密码
// @Tags 用户管理
// @Security Bearer
// @Param request body ChangePasswordRequest true "密码信息"
// @Success 200 {object} httpx.Response
// @Router /api/user/change-password [post]
func (h *Handler) ChangePassword(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}

	var req ChangePasswordRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}

	if err := h.svc.ChangePassword(c.Request.Context(), userID, req); err != nil {
		h.writeErr(c, err, "密码修改失败")
		return
	}
	httpx.OKMsg(c, "密码修改成功", nil)
}

// UploadAvatar 上传头像（multipart 字段名 file）
// @Summary 上传头像
// @Tags 用户管理
// @Accept multipart/form-data
// @Security Bearer
// @Param file formData file true "头像文件"
// @Success 200 {object} httpx.Response
// @Router /api/user/avatar [post]
func (h *Handler) UploadAvatar(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}

	file, err := c.FormFile("file")
	if err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请选择头像文件")
		return
	}

	data, err := h.svc.UploadAvatar(c.Request.Context(), userID, file)
	if err != nil {
		h.writeErr(c, err, "上传头像失败")
		return
	}
	httpx.OKMsg(c, "上传头像成功", data)
}

// writeErr 把领域错误映射为业务码（统一 HTTP 200 + code，符合前端契约）。
func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrUserNotFound):
		httpx.Fail(c, httpx.CodeNotFound, ErrUserNotFound.Error())
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, domainMsg(err, ErrInvalidInput))
	case errors.Is(err, ErrOldPasswordMismatch):
		httpx.Fail(c, httpx.CodeBadRequest, ErrOldPasswordMismatch.Error())
	case errors.Is(err, ErrInternal):
		httpx.Fail(c, httpx.CodeServerError, domainMsg(err, ErrInternal))
	default:
		slog.Error(fallback, "path", c.FullPath(), "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
	}
}

// domainMsg 去掉领域错误前缀，得到可直接展示的文案。
func domainMsg(err error, prefix error) string {
	return strings.TrimPrefix(err.Error(), prefix.Error()+": ")
}
