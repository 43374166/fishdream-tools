package order

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
	"FishDreamGo/internal/platform/storage"
)

// Handler 订单 HTTP 层：只做参数解析、鉴权上下文读取与响应封装。
type Handler struct {
	svc *Service
	// upload 订单图片上传（OBS 未配置时回落本地存储）
	upload storage.Uploader
}

// NewHandler 创建订单 HTTP 处理器。
func NewHandler(svc *Service, upload storage.Uploader) *Handler {
	return &Handler{svc: svc, upload: upload}
}

// allowedOrderColumns 排序字段白名单：request 参数直接进 ORDER BY 会造成列名注入。
var allowedOrderColumns = map[string]string{
	"id":              "id",
	"orderNo":         "order_no",
	"model":           "model",
	"startTime":       "start_time",
	"endTime":         "end_time",
	"createTime":      "create_time",
	"updateTime":      "update_time",
	"dailyOutput":     "daily_output",
	"monthlyOutput":   "monthly_output",
	"specification":   "specification",
	"batchNo":         "batch_no",
	"spindleSpeed":    "spindle_speed",
	"expectedEndTime": "expected_end_time",
}

// List 订单列表
// @Router /order/get-orders [get]
func (h *Handler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}

	page := httpx.ParsePage(c, 10, 100)
	orderBy := allowedOrderColumns[strings.TrimSpace(c.Query("orderByColumn"))]
	if orderBy == "" {
		orderBy = "id"
	}
	sortOrder := "DESC"
	if strings.EqualFold(c.Query("isAsc"), "asc") {
		sortOrder = "ASC"
	}

	res, err := h.svc.List(c.Request.Context(), ListQuery{
		UserID:    userID,
		PageNum:   page.PageNum,
		PageSize:  page.PageSize,
		OrderNo:   c.Query("orderNo"),
		Model:     c.Query("model"),
		StartTime: c.Query("startTime"),
		EndTime:   c.Query("endTime"),
		OrderBy:   orderBy,
		SortOrder: sortOrder,
	})
	if err != nil {
		slog.Error("查询订单列表失败", "user_id", userID, "err", err)
		c.JSON(http.StatusOK, gin.H{"code": httpx.CodeServerError, "msg": "查询订单列表失败"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"code":  http.StatusOK,
		"rows":  res.Rows,
		"msg":   "查询订单成功",
		"total": res.Total,
	})
}

// Create 创建订单
// @Router /order/add-order [post]
func (h *Handler) Create(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}

	var in Order
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusOK, gin.H{"code": httpx.CodeBadRequest, "msg": "参数绑定失败: " + err.Error()})
		return
	}
	// 归属只能来自令牌
	in.UserID = userID

	created, err := h.svc.Create(c.Request.Context(), &in)
	if err != nil {
		h.writeErr(c, err, "创建订单失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": http.StatusOK, "msg": "创建成功", "data": created})
}

// Update 更新订单
// @Router /order/update-order [put]
func (h *Handler) Update(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}

	var in Order
	if err := c.ShouldBindJSON(&in); err != nil {
		c.JSON(http.StatusOK, gin.H{"code": httpx.CodeBadRequest, "msg": "参数绑定失败: " + err.Error()})
		return
	}
	in.UserID = userID

	updated, err := h.svc.Update(c.Request.Context(), &in)
	if err != nil {
		h.writeErr(c, err, "更新订单失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": http.StatusOK, "msg": "订单更新成功", "data": updated})
}

// Delete 删除订单（前端使用 DELETE + body {id}）
// @Router /order/delete-order [delete]
func (h *Handler) Delete(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}

	var body struct {
		ID *uint `json:"id"`
	}
	if err := c.ShouldBindJSON(&body); err != nil {
		c.JSON(http.StatusOK, gin.H{"code": httpx.CodeBadRequest, "msg": "参数错误"})
		return
	}

	if err := h.svc.Delete(c.Request.Context(), body.ID, userID); err != nil {
		h.writeErr(c, err, "删除订单失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": http.StatusOK, "msg": "删除成功", "data": gin.H{"id": *body.ID}})
}

// Detail 订单详情
// @Router /order/get-order-detail/{id} [get]
func (h *Handler) Detail(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	o, err := h.svc.Detail(c.Request.Context(), c.Param("id"), userID)
	if err != nil {
		h.writeErr(c, err, "查询订单详情失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": http.StatusOK, "msg": "查询成功", "data": o})
}

// UploadImage 上传订单图片
// @Router /order/upload-file [post]
func (h *Handler) UploadImage(c *gin.Context) {
	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusOK, gin.H{"code": httpx.CodeBadRequest, "msg": "请选择文件"})
		return
	}

	res, err := h.upload.Save(c.Request.Context(), file, storage.SaveOptions{
		Prefix: "orders",
		// 订单图片只允许图片类型（原实现未做任何类型与大小校验，且直接用客户端文件名当对象键）
		AllowedExt: []string{".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"},
	})
	if err != nil {
		slog.Error("上传订单图片失败", "err", err, "filename", file.Filename)
		c.JSON(http.StatusOK, gin.H{"code": httpx.CodeServerError, "msg": "文件上传失败: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"code": http.StatusOK,
		"msg":  "文件上传成功",
		"data": gin.H{
			"objectKey": res.ObjectKey,
			"url":       res.URL,
			"size":      res.Size,
			"status":    "success",
			"preview":   true,
			"filename":  res.FileName,
			"name":      res.FileName,
		},
	})
}

// writeErr 把领域错误映射为业务码（统一 HTTP 200 + code，符合前端契约）。
func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		c.JSON(http.StatusOK, gin.H{"code": httpx.CodeNotFound, "msg": "未找到对应订单"})
	case errors.Is(err, ErrMissingID):
		c.JSON(http.StatusOK, gin.H{"code": httpx.CodeBadRequest, "msg": "缺少订单ID"})
	case errors.Is(err, ErrDuplicateOrderNo):
		c.JSON(http.StatusOK, gin.H{"code": httpx.CodeBadRequest, "msg": "订单编号已存在，请修改后重试"})
	case errors.Is(err, ErrInvalidInput):
		c.JSON(http.StatusOK, gin.H{"code": httpx.CodeBadRequest, "msg": strings.TrimPrefix(err.Error(), ErrInvalidInput.Error()+": ")})
	default:
		slog.Error(fallback, "err", err)
		c.JSON(http.StatusOK, gin.H{"code": httpx.CodeServerError, "msg": fallback})
	}
}
