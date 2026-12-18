package dict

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

// Handler 字典 HTTP 层：只做参数解析与响应封装，不出现 SQL。
//
// 响应形状是前端硬契约（md2card/src/api/System/dict.ts）：
//   - 列表：{"code":200,"msg":...,"data":[...],"rows":[...],"total":N}
//     （data 与 rows 同时返回：不同页面分别读这两个键）
//   - 单条：{"code":200,"msg":...,"data":{...}}（单对象接口不输出 rows）
//   - 失败：HTTP 200 + 业务码（400/404/500）+ msg，前端按 body.code 判定成功与否。
type Handler struct {
	svc *Service
}

// NewHandler 创建字典 HTTP 处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// allowedTypeOrderColumns 字典类型排序字段白名单：请求参数直接进 ORDER BY 会造成列名注入。
var allowedTypeOrderColumns = map[string]string{
	"id":       "id",
	"dictName": "dictName",
	"dictType": "dictType",
	"remark":   "remark",
}

// allowedDataOrderColumns 字典数据排序字段白名单。
var allowedDataOrderColumns = map[string]string{
	"id":         "id",
	"dictTypeId": "dictTypeId",
	"dictLabel":  "dictLabel",
	"dictValue":  "dictValue",
	"dictSort":   "dictSort",
	"isDefault":  "isDefault",
	"cssClass":   "cssClass",
	"listClass":  "listClass",
	"remark":     "remark",
}

// resolveOrderColumn 把 orderByColumn 映射为白名单列名，未命中返回空串（走仓储默认排序）。
func resolveOrderColumn(allowed map[string]string, raw string) string {
	if col, ok := allowed[strings.TrimSpace(raw)]; ok {
		return col
	}
	return ""
}

// resolveSortOrder 只允许 ASC/DESC，其余（含注入串）一律按 DESC 处理。
func resolveSortOrder(isAsc string) string {
	if strings.EqualFold(strings.TrimSpace(isAsc), "asc") {
		return "ASC"
	}
	return "DESC"
}

// ListTypes 字典类型列表
// @Router /system/get-dict-type-list [get]
func (h *Handler) ListTypes(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	page := httpx.ParsePage(c, 10, 100)
	res, err := h.svc.ListTypes(c.Request.Context(), DictTypeListQuery{
		PageNum:   page.PageNum,
		PageSize:  page.PageSize,
		Keyword:   c.Query("keyword"),
		DictName:  c.Query("dictName"),
		DictType:  c.Query("dictType"),
		OrderBy:   resolveOrderColumn(allowedTypeOrderColumns, c.Query("orderByColumn")),
		SortOrder: resolveSortOrder(c.Query("isAsc")),
	})
	if err != nil {
		slog.Error("查询字典类型失败", "err", err)
		httpx.Fail(c, httpx.CodeServerError, "查询字典类型失败")
		return
	}
	writeList(c, "获取字典类型列表成功", res.Rows, res.Total)
}

// AddType 新增字典类型
// @Router /system/add-dict-type [post]
func (h *Handler) AddType(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	var req DictTypeRequest
	// 绑定失败必须立即 return：继续执行会用零值结构体写库，
	// 插入一条 dictName/dictType 均为空的脏记录（第二次还会撞唯一键报 1062）
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	created, err := h.svc.AddType(c.Request.Context(), req)
	if err != nil {
		h.writeErr(c, err, "字典类型不存在", "添加字典类型失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "添加字典类型成功", "data": created})
}

// EditType 编辑字典类型（前端用 POST + body，同时保留 PUT）
// @Router /system/edit-dict-type [put]
func (h *Handler) EditType(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	var req DictTypeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	updated, err := h.svc.EditType(c.Request.Context(), req)
	if err != nil {
		h.writeErr(c, err, "字典类型不存在", "编辑字典类型失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "编辑字典类型成功", "data": updated})
}

// DeleteType 删除字典类型（前端用 POST + body {dictId}，同时保留 DELETE）
// @Router /system/delete-dict-type [delete]
func (h *Handler) DeleteType(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	var req DictTypeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	id, err := h.svc.DeleteType(c.Request.Context(), req)
	if err != nil {
		h.writeErr(c, err, "字典类型不存在", "删除字典类型失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "删除字典类型成功", "data": gin.H{"id": id}})
}

// ListData 字典数据列表
// @Router /system/get-dict-data-list [get]
func (h *Handler) ListData(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	// dictTypeId 必须显式传：缺省或非法一律 400，绝不放行成「查全表」。
	// （dictTypeId=0 也是合法条件，会被如实过滤，不会被 GORM 丢弃。）
	raw := strings.TrimSpace(c.Query("dictTypeId"))
	if raw == "" {
		httpx.Fail(c, httpx.CodeBadRequest, "缺少dictTypeId")
		return
	}
	dictTypeID, err := strconv.Atoi(raw)
	if err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "无效的dictTypeId")
		return
	}

	page := httpx.ParsePage(c, 10, 100)
	res, err := h.svc.ListData(c.Request.Context(), DictDataListQuery{
		PageNum:    page.PageNum,
		PageSize:   page.PageSize,
		DictTypeID: dictTypeID,
		DictLabel:  c.Query("dictLabel"),
		OrderBy:    resolveOrderColumn(allowedDataOrderColumns, c.Query("orderByColumn")),
		SortOrder:  resolveSortOrder(c.Query("isAsc")),
	})
	if err != nil {
		slog.Error("查询字典数据失败", "err", err)
		httpx.Fail(c, httpx.CodeServerError, "查询字典数据失败")
		return
	}
	writeList(c, "获取字典列表成功", res.Rows, res.Total)
}

// AddData 新增字典数据
// @Router /system/add-dict-data [post]
func (h *Handler) AddData(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	var req DictDataRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	created, err := h.svc.AddData(c.Request.Context(), req)
	if err != nil {
		h.writeErr(c, err, "字典数据不存在", "添加字典数据失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "添加字典数据成功", "data": created})
}

// EditData 编辑字典数据
// @Router /system/edit-dict-data [put]
func (h *Handler) EditData(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	var req DictDataRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	updated, err := h.svc.EditData(c.Request.Context(), req)
	if err != nil {
		h.writeErr(c, err, "字典数据不存在", "编辑字典数据失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "编辑字典数据成功", "data": updated})
}

// DeleteData 删除字典数据（前端用 POST + body {dictDataId}，同时保留 DELETE）
// @Router /system/delete-dict-data [delete]
func (h *Handler) DeleteData(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	var req DictDataRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误")
		return
	}
	id, err := h.svc.DeleteData(c.Request.Context(), req)
	if err != nil {
		h.writeErr(c, err, "字典数据不存在", "删除字典数据失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "删除字典数据成功", "data": gin.H{"id": id}})
}

// DataByType 按字典编码获取字典数据
// @Router /system/getDictData-byType/{dictType} [get]
func (h *Handler) DataByType(c *gin.Context) {
	if !requireAuth(c) {
		return
	}
	rows, err := h.svc.DataByType(c.Request.Context(), c.Param("dictType"))
	if err != nil {
		h.writeErr(c, err, "字典类型不存在", "查询字典数据失败")
		return
	}
	// 列表接口：data 与 rows 同时返回，无分页（前端按类型一次性取全量）
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "查询字典数据成功", "data": rows, "rows": rows})
}

// writeList 输出分页列表：data 与 rows 同时存在（前端不同页面读不同的键）。
func writeList(c *gin.Context, msg string, rows any, total int64) {
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": msg, "data": rows, "rows": rows, "total": total})
}

// writeErr 把领域错误映射为业务码（统一 HTTP 200 + code，符合前端契约）。
func (h *Handler) writeErr(c *gin.Context, err error, notFoundMsg, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, notFoundMsg)
	case errors.Is(err, ErrMissingID):
		httpx.Fail(c, httpx.CodeBadRequest, "缺少主键ID")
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
