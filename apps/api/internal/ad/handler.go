package ad

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/platform/httpx"
)

// Handler 广告 HTTP 层：只做参数解析与响应封装。
//
// 响应形状是前端契约（md2card/src/api/Ad/index.ts 与桌面端 file-recovery 的 net 层）：
//   - 公开列表：{"code":200,"msg":"查询成功","data":{"list":[...],"total":N,"position":"app_banner"}}
//   - 后台列表：{"code":200,"msg":"查询成功","rows":[...],"total":N}
//   - 详情：    {"code":200,"msg":"查询成功","data":{...}}
//   - 新增：    {"code":200,"msg":"新增成功","data":{...}}
//   - 修改/改状态：{"code":200,"msg":"更新成功","data":null}
//   - 删除：    {"code":200,"msg":"删除成功"}
//   - 失败：    HTTP 200 + 业务码（400/404/500），前端按 body.code 判定成功与否
type Handler struct {
	svc *Service
}

// NewHandler 创建广告 HTTP 处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// PublicList 对客户端 / 官网公开的广告列表（无需登录）。
// @Router /ad/list [get]
func (h *Handler) PublicList(c *gin.Context) {
	limit := 0
	if raw := strings.TrimSpace(c.Query("limit")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil {
			limit = parsed
		}
	}

	list, err := h.svc.PublicList(c.Request.Context(), PublicListParams{
		Position: c.Query("position"),
		Limit:    limit,
	})
	if err != nil {
		h.writeErr(c, err, "查询广告失败")
		return
	}

	position := strings.TrimSpace(c.Query("position"))
	if position == "" {
		position = PositionAppBanner
	}
	httpx.OKMsg(c, "查询成功", gin.H{
		"list":     list,
		"total":    len(list),
		"position": position,
	})
}

// List 后台分页查询广告
// @Router /ad/manage/list [get]
func (h *Handler) List(c *gin.Context) {
	page := httpx.ParsePage(c, 10, 200)

	var status *int
	if raw := strings.TrimSpace(c.Query("status")); raw != "" && !strings.EqualFold(raw, "all") {
		if value, err := strconv.Atoi(raw); err == nil && IsValidStatus(value) {
			status = &value
		}
	}

	res, err := h.svc.List(c.Request.Context(), ListQuery{
		PageNum:  page.PageNum,
		PageSize: page.PageSize,
		Keyword:  c.Query("keyword"),
		Position: c.Query("position"),
		Status:   status,
	})
	if err != nil {
		h.writeErr(c, err, "查询广告失败")
		return
	}

	httpx.Page(c, res.Rows, res.Total)
}

// Detail 查询单条广告
// @Router /ad/manage/detail/{id} [get]
func (h *Handler) Detail(c *gin.Context) {
	record, err := h.svc.Detail(c.Request.Context(), c.Param("id"))
	if err != nil {
		h.writeErr(c, err, "查询广告失败")
		return
	}
	httpx.OKMsg(c, "查询成功", record)
}

// Create 新增广告
// @Router /ad/manage/create [post]
func (h *Handler) Create(c *gin.Context) {
	var params SaveParams
	if err := c.ShouldBindJSON(&params); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数绑定失败: "+err.Error())
		return
	}

	record, err := h.svc.Create(c.Request.Context(), params)
	if err != nil {
		h.writeErr(c, err, "新增广告失败")
		return
	}
	httpx.OKMsg(c, "新增成功", record)
}

// Update 修改广告
// @Router /ad/manage/update/{id} [put]
func (h *Handler) Update(c *gin.Context) {
	var params SaveParams
	if err := c.ShouldBindJSON(&params); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数绑定失败: "+err.Error())
		return
	}

	if err := h.svc.Update(c.Request.Context(), c.Param("id"), params); err != nil {
		h.writeErr(c, err, "更新广告失败")
		return
	}
	httpx.OKMsg(c, "更新成功", nil)
}

// UpdateStatus 启用 / 停用广告
// @Router /ad/manage/status/{id} [put]
func (h *Handler) UpdateStatus(c *gin.Context) {
	var params StatusParams
	if err := c.ShouldBindJSON(&params); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数绑定失败: "+err.Error())
		return
	}

	if err := h.svc.UpdateStatus(c.Request.Context(), c.Param("id"), params.Status); err != nil {
		h.writeErr(c, err, "更新广告状态失败")
		return
	}
	httpx.OKMsg(c, "更新成功", nil)
}

// Delete 删除广告
// @Router /ad/manage/delete/{id} [delete]
func (h *Handler) Delete(c *gin.Context) {
	if err := h.svc.Delete(c.Request.Context(), c.Param("id")); err != nil {
		h.writeErr(c, err, "删除广告失败")
		return
	}
	// 与既有领域保持一致：成功且无数据时 body 只有 code/msg
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "删除成功"})
}

// Positions 返回全部合法广告位（后台下拉框使用）
// @Router /ad/manage/positions [get]
func (h *Handler) Positions(c *gin.Context) {
	httpx.OKMsg(c, "查询成功", gin.H{"options": h.svc.Positions()})
}

// writeErr 把领域错误映射为业务码（统一 HTTP 200 + code，符合前端契约）。
func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, "广告不存在或已被删除")
	case errors.Is(err, ErrInvalidID):
		httpx.Fail(c, httpx.CodeBadRequest, "无效的ID格式")
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, domainMsg(err, ErrInvalidInput))
	case errors.Is(err, ErrSave):
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, "保存失败，请稍后再试")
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
