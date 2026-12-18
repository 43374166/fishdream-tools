package menu

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

// Handler 菜单 HTTP 层：只做参数解析、鉴权上下文读取与响应封装，不出现 SQL。
//
// 响应形状是前端硬契约（md2card/src/api/System/menu.ts）：
//   - 菜单树：{"code":200,"msg":...,"data":[...],"rows":[...]}
//     data 与 rows 必须同时返回：不同页面分别读这两个键；
//   - 新增/编辑/删除：{"code":200,"msg":...,"data":{...}}（单对象接口不输出 rows）；
//   - 失败：HTTP 200 + 业务码（400/404/500）+ msg，前端按 body.code 判定成功与否。
type Handler struct {
	svc *Service
}

// NewHandler 创建菜单 HTTP 处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// List 获取全部菜单树
// @Router /system/get-menu-list [get]
func (h *Handler) List(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	tree, err := h.svc.List(c.Request.Context())
	h.writeTree(c, "获取菜单列表成功", tree, err, "查询菜单失败")
}

// Routes 获取全部路由树
// @Router /system/get-routes [get]
func (h *Handler) Routes(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	tree, err := h.svc.List(c.Request.Context())
	h.writeTree(c, "获取路由成功", tree, err, "查询菜单失败")
}

// UserRoutes 获取当前登录用户的菜单树（任何已登录用户都要能拿到，前端动态路由依赖它）
// @Router /system/user/getRoutes [get]
func (h *Handler) UserRoutes(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	tree, err := h.svc.UserTree(c.Request.Context(), userID)
	h.writeTree(c, "获取菜单树成功", tree, err, "查询用户菜单失败")
}

// Add 新增菜单
// @Router /system/add-menu [post]
func (h *Handler) Add(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	var form MenuForm
	if err := c.ShouldBindJSON(&form); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数绑定失败: "+err.Error())
		return
	}
	created, err := h.svc.Create(c.Request.Context(), form)
	if err != nil {
		h.writeErr(c, err, "添加菜单失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "菜单添加成功", "data": created})
}

// Edit 编辑菜单
// @Router /system/edit-menu [put]
func (h *Handler) Edit(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	var form MenuForm
	if err := c.ShouldBindJSON(&form); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数绑定失败: "+err.Error())
		return
	}
	updated, err := h.svc.Update(c.Request.Context(), form)
	if err != nil {
		h.writeErr(c, err, "编辑菜单失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "菜单编辑成功", "data": updated})
}

// Delete 删除菜单（前端用 DELETE + query 参数 id）
// @Router /system/delete-menu [delete]
func (h *Handler) Delete(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	id, err := strconv.ParseInt(strings.TrimSpace(c.Query("id")), 10, 64)
	if err != nil || id <= 0 {
		httpx.Fail(c, httpx.CodeBadRequest, "无效的菜单ID")
		return
	}
	deleted, err := h.svc.Delete(c.Request.Context(), id)
	if err != nil {
		h.writeErr(c, err, "删除菜单失败")
		return
	}
	// 历史响应形状：data.deleted_ids（连自身与全部后代），保留键名不动
	c.JSON(http.StatusOK, gin.H{
		"code": httpx.CodeOK,
		"msg":  "菜单删除成功",
		"data": gin.H{"deleted_ids": deleted},
	})
}

// writeTree 输出菜单树：data 与 rows 同时存在（前端不同页面读不同的键）。
func (h *Handler) writeTree(c *gin.Context, msg string, tree []*MenuTreeNode, err error, fallback string) {
	if err != nil {
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
		return
	}
	if tree == nil {
		tree = make([]*MenuTreeNode, 0)
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": msg, "data": tree, "rows": tree})
}

// writeErr 把领域错误映射为业务码（统一 HTTP 200 + code，符合前端契约）。
func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, "菜单不存在")
	case errors.Is(err, ErrMissingID):
		httpx.Fail(c, httpx.CodeBadRequest, "缺少菜单ID")
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, strings.TrimPrefix(err.Error(), ErrInvalidInput.Error()+": "))
	default:
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
	}
}

// requireAuth 兜底校验登录态：路由已挂认证中间件，这里避免「漏挂中间件」时裸奔。
func requireAuth(c *gin.Context) bool {
	if _, ok := middleware.GetUserID(c); !ok {
		httpx.Unauthorized(c, "用户未认证")
		return false
	}
	return true
}
