package file

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

// Handler 文件领域 HTTP 层：只做参数解析、鉴权上下文读取与响应封装。
//
// 响应形状是前端硬契约（md2card/src/api/System/upload.ts）：
//   - 成功：{"code":200,"msg":...,"data":...}；列表为 {"code":200,"msg":"查询成功","rows":[...],"total":N}
//   - 失败：HTTP 200 + 业务码（400/404/500）+ msg，前端按 code 判定成功与否
type Handler struct {
	svc *Service
}

// NewHandler 创建文件领域 HTTP 处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// allowedFileOrderColumns 排序字段白名单：请求参数直接进 ORDER BY 会造成列名注入。
var allowedFileOrderColumns = map[string]string{
	"id":         "id",
	"fileName":   "file_name",
	"fileSize":   "file_size",
	"createTime": "create_time",
	"deletedAt":  "deleted_at",
}

// UploadChunk 上传单个分片
// @Router /file/upload-chunk [post]
func (h *Handler) UploadChunk(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}

	chunk, err := c.FormFile("chunk")
	if err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "获取分片失败: "+err.Error())
		return
	}

	res, err := h.svc.UploadChunk(c.Request.Context(), userID, ChunkUpload{
		FileKey: c.PostForm("fileKey"),
		Index:   c.PostForm("index"),
		Hash:    c.PostForm("hash"),
		Chunk:   chunk,
	})
	if err != nil {
		h.writeErr(c, err, "上传分片失败")
		return
	}

	msg := "分片上传成功"
	if res.Existed {
		msg = "分片已存在"
	}
	httpx.OKMsg(c, msg, gin.H{"index": res.Index, "size": res.Size})
}

// UploadedChunks 查询已上传的分片索引（断点续传）
// @Router /file/uploaded-chunks [get]
func (h *Handler) UploadedChunks(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}

	uploaded, err := h.svc.UploadedChunks(c.Request.Context(), userID, c.Query("fileKey"))
	if err != nil {
		h.writeErr(c, err, "查询已上传分片失败")
		return
	}
	httpx.OKMsg(c, "查询成功", gin.H{"uploaded": uploaded})
}

// DeleteChunks 清理临时分片
// @Router /file/chunks [delete]
func (h *Handler) DeleteChunks(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}

	if err := h.svc.DeleteChunks(c.Request.Context(), userID, c.Query("fileKey")); err != nil {
		h.writeErr(c, err, "清理临时分片失败")
		return
	}
	// 历史形状：成功但无数据时 body 只有 code/msg
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "清理成功"})
}

// Merge 合并分片：校验完整性并写入文件库
// @Router /file/merge [post]
func (h *Handler) Merge(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}

	var req MergeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误: "+err.Error())
		return
	}
	// 归属只能来自令牌
	req.OwnerID = int64(userID)

	res, err := h.svc.Merge(c.Request.Context(), req)
	if err != nil {
		h.writeErr(c, err, "合并文件失败")
		return
	}

	msg := "文件合并成功"
	if res.Instant {
		msg = "文件已存在（秒传）"
	}
	httpx.OKMsg(c, msg, res.File)
}

// Check 秒传检测：根据文件 MD5 判断是否已入库
// @Router /file/check [post]
func (h *Handler) Check(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	var req CheckRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数错误: "+err.Error())
		return
	}

	res, err := h.svc.Check(c.Request.Context(), userID, req.FileHash)
	if err != nil {
		h.writeErr(c, err, "秒传检测失败")
		return
	}

	msg := "文件不存在"
	if res.Exists {
		msg = "文件已存在（可秒传）"
	}
	httpx.OKMsg(c, msg, gin.H{"exists": res.Exists, "file": res.File})
}

// List 文件列表：分页 + 文件名模糊搜索 + 类型过滤；deleted=1 查询回收站
// @Router /file/list [get]
func (h *Handler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	page := httpx.ParsePage(c, 12, 100)

	orderByColumn := strings.TrimSpace(c.Query("orderByColumn"))
	orderBy := allowedFileOrderColumns[orderByColumn]
	if orderBy == "" {
		orderBy = "id"
	}
	sortOrder := "DESC"
	if strings.EqualFold(strings.TrimSpace(c.Query("isAsc")), "asc") {
		sortOrder = "ASC"
	}

	res, err := h.svc.List(c.Request.Context(), ListQuery{
		OwnerID:         userID,
		PageNum:         page.PageNum,
		PageSize:        page.PageSize,
		Keyword:         strings.TrimSpace(c.Query("keyword")),
		FileType:        strings.TrimSpace(c.Query("type")),
		Deleted:         c.DefaultQuery("deleted", "0"),
		OrderBy:         orderBy,
		SortOrder:       sortOrder,
		OrderByExplicit: orderByColumn != "",
	})
	if err != nil {
		h.writeErr(c, err, "查询文件列表失败")
		return
	}
	httpx.Page(c, res.Rows, res.Total)
}

// Delete 软删除：将文件移入回收站
// @Router /file/delete/{id} [delete]
func (h *Handler) Delete(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	if err := h.svc.SoftDelete(c.Request.Context(), userID, c.Param("id")); err != nil {
		h.writeErr(c, err, "移入回收站失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "已移入回收站"})
}

// Restore 从回收站恢复文件
// @Router /file/restore/{id} [post]
func (h *Handler) Restore(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	if err := h.svc.Restore(c.Request.Context(), userID, c.Param("id")); err != nil {
		h.writeErr(c, err, "恢复文件失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "恢复成功"})
}

// DeletePermanent 永久删除：删除本地文件 / OBS 对象与数据库记录
// @Router /file/delete-permanent/{id} [delete]
func (h *Handler) DeletePermanent(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	if err := h.svc.DeletePermanent(c.Request.Context(), userID, c.Param("id")); err != nil {
		h.writeErr(c, err, "永久删除文件失败")
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "永久删除成功"})
}

// writeErr 把领域错误映射为业务码（统一 HTTP 200 + code，符合前端契约）。
func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, "文件不存在")
	case errors.Is(err, ErrInvalidID):
		httpx.Fail(c, httpx.CodeBadRequest, "非法的文件ID")
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, domainMsg(err, ErrInvalidInput))
	case errors.Is(err, ErrInternal):
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, domainMsg(err, ErrInternal))
	default:
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
	}
}

// domainMsg 去掉领域错误前缀，得到可直接展示的文案。
func domainMsg(err error, prefix error) string {
	return strings.TrimPrefix(err.Error(), prefix.Error()+": ")
}
