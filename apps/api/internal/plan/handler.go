package plan

import (
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

const (
	maxJSONBytes   = 2 << 20
	maxSmallJSON   = 64 << 10
	maxUploadBytes = MaxAssetUploadBytes + MaxThumbUploadBytes + (2 << 20)
)

var safeHostPattern = regexp.MustCompile(`^[A-Za-z0-9.\-:\[\]]+$`)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) Generate(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxSmallJSON)
	var req GenerateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "策划生成参数格式不正确")
		return
	}
	data, err := h.svc.Generate(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "生成拍摄策划失败")
		return
	}
	message := "拍摄策划已生成"
	if data.Fallback {
		message = "已降级生成拍摄策划"
	}
	httpx.OKMsg(c, message, data)
}

func (h *Handler) ListProjects(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	data, err := h.svc.ListProjects(c.Request.Context(), userID)
	if err != nil {
		h.writeErr(c, err, "加载拍摄策划失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) CreateProject(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxJSONBytes)
	var req SaveProjectRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "策划保存参数格式不正确")
		return
	}
	data, err := h.svc.CreateProject(c.Request.Context(), userID, req.Project)
	if err != nil {
		h.writeErr(c, err, "保存拍摄策划失败")
		return
	}
	httpx.OKMsg(c, "拍摄策划已保存", data)
}

func (h *Handler) GetProject(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	data, err := h.svc.GetProject(c.Request.Context(), userID, c.Param("id"))
	if err != nil {
		h.writeErr(c, err, "加载拍摄策划失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) UpdateProject(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxJSONBytes)
	var req SaveProjectRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "策划保存参数格式不正确")
		return
	}
	data, err := h.svc.UpdateProject(c.Request.Context(), userID, c.Param("id"), req)
	if err != nil {
		h.writeErr(c, err, "保存拍摄策划失败")
		return
	}
	httpx.OKMsg(c, "拍摄策划已保存", data)
}

func (h *Handler) DeleteProject(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	if err := h.svc.DeleteProject(c.Request.Context(), userID, c.Param("id")); err != nil {
		h.writeErr(c, err, "删除拍摄策划失败")
		return
	}
	httpx.OKMsg(c, "拍摄策划已删除", nil)
}

func (h *Handler) ShareProject(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 16<<10)
	var req ShareRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "分享参数格式不正确")
		return
	}
	data, err := h.svc.UpdateShareConfig(
		c.Request.Context(),
		userID,
		c.Param("id"),
		req,
		requestOrigin(c),
	)
	if err != nil {
		h.writeErr(c, err, "生成分享链接失败")
		return
	}
	httpx.OKMsg(c, "分享链接已刷新，旧链接已失效", data)
}

func (h *Handler) UploadAsset(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxUploadBytes)
	fullFile, err := c.FormFile("file")
	if err != nil {
		h.writeUploadError(c, err)
		return
	}
	thumbFile, thumbErr := c.FormFile("thumb")
	if thumbErr != nil {
		thumbFile = nil
	}
	data, err := h.svc.UploadAsset(
		c.Request.Context(),
		userID,
		c.Param("id"),
		fullFile,
		thumbFile,
	)
	if err != nil {
		h.writeErr(c, err, "上传参考图失败")
		return
	}
	httpx.OKMsg(c, "参考图已上传", data)
}

func (h *Handler) DeleteAsset(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	data, err := h.svc.DeleteAsset(
		c.Request.Context(),
		userID,
		c.Param("id"),
		c.Param("assetId"),
	)
	if err != nil {
		h.writeErr(c, err, "删除参考图失败")
		return
	}
	httpx.OKMsg(c, "参考图已删除", data)
}

func (h *Handler) GetShare(c *gin.Context) {
	data, err := h.svc.LookupShare(c.Request.Context(), c.Param("token"))
	if err != nil {
		h.writeErr(c, err, "加载分享策划失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) SaveShare(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxJSONBytes)
	var req SaveShareRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "共创保存参数格式不正确")
		return
	}
	data, err := h.svc.UpdateShare(c.Request.Context(), c.Param("token"), req)
	if err != nil {
		if errors.Is(err, ErrConflict) && data != nil {
			c.JSON(http.StatusConflict, httpx.Response{
				Code: 409,
				Msg:  "策划已被其他人更新，请选择合并或覆盖",
				Data: data,
			})
			return
		}
		h.writeErr(c, err, "保存共创修改失败")
		return
	}
	httpx.OKMsg(c, "共创修改已保存", data)
}

func (h *Handler) writeUploadError(c *gin.Context, err error) {
	if strings.Contains(strings.ToLower(err.Error()), "too large") {
		httpx.Fail(c, httpx.CodeBadRequest, "参考图过大，请压缩后再上传")
		return
	}
	httpx.Fail(c, httpx.CodeBadRequest, "请选择要上传的参考图")
}

func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrInvalidInput), errors.Is(err, ErrUnsupportedImage), errors.Is(err, ErrQuotaExceeded):
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	case errors.Is(err, ErrNotFound), errors.Is(err, ErrShareNotFound):
		httpx.Fail(c, httpx.CodeNotFound, err.Error())
	case errors.Is(err, ErrReadOnly):
		httpx.Forbidden(c, err.Error())
	case errors.Is(err, ErrShareExpired):
		httpx.Fail(c, 410, err.Error())
	case errors.Is(err, ErrConflict):
		httpx.Fail(c, 409, err.Error())
	default:
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback+"，请稍后重试")
	}
}

func requestOrigin(c *gin.Context) string {
	scheme := firstForwardedValue(c.GetHeader("X-Forwarded-Proto"))
	if scheme != "http" && scheme != "https" {
		if c.Request.TLS != nil {
			scheme = "https"
		} else {
			scheme = "http"
		}
	}
	host := firstForwardedValue(c.GetHeader("X-Forwarded-Host"))
	if host == "" {
		host = strings.TrimSpace(c.Request.Host)
	}
	if host == "" || !safeHostPattern.MatchString(host) {
		return ""
	}
	port := firstForwardedValue(c.GetHeader("X-Forwarded-Port"))
	if port != "" && !hostHasPort(host) {
		if (scheme == "http" && port != "80") || (scheme == "https" && port != "443") {
			host += ":" + port
		}
	}
	return scheme + "://" + host
}

func firstForwardedValue(value string) string {
	if index := strings.IndexByte(value, ','); index >= 0 {
		value = value[:index]
	}
	value = strings.ToLower(strings.TrimSpace(value))
	return value
}

func hostHasPort(host string) bool {
	if strings.HasPrefix(host, "[") {
		return strings.Contains(host, "]:")
	}
	return strings.Count(host, ":") == 1
}
