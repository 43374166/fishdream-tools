package imagelibrary

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

type Handler struct {
	svc *Service
}

func NewHandler(svc *Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) List(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	items, err := h.svc.List(c.Request.Context(), userID)
	if err != nil {
		h.writeErr(c, err, "加载图片库失败")
		return
	}
	httpx.OKMsg(c, "查询成功", gin.H{"images": items})
}

func (h *Handler) Upload(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, MaxImageBytes+(1<<20))
	file, err := c.FormFile("file")
	if err != nil {
		file, err = c.FormFile("image")
	}
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "too large") {
			httpx.Fail(c, httpx.CodeBadRequest, "图片不能超过 8MB")
			return
		}
		httpx.Fail(c, httpx.CodeBadRequest, "请选择要上传的图片")
		return
	}
	data, err := h.svc.Upload(c.Request.Context(), userID, file)
	if err != nil {
		h.writeErr(c, err, "上传图片失败")
		return
	}
	httpx.OKMsg(c, "图片上传成功", data)
}

func (h *Handler) Delete(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "用户未认证")
		return
	}
	if err := h.svc.Delete(c.Request.Context(), userID, c.Param("imageId")); err != nil {
		h.writeErr(c, err, "删除图片失败")
		return
	}
	httpx.OKMsg(c, "图片已删除", true)
}

func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, strings.TrimPrefix(err.Error(), ErrInvalidInput.Error()+": "))
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, ErrNotFound.Error())
	default:
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServerError, fallback)
	}
}
