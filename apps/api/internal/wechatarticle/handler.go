package wechatarticle

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/ai"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
)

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
	var req GenerateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "AI 生成参数格式不正确")
		return
	}
	data, err := h.svc.Generate(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "AI 生成公众号文章失败")
		return
	}
	msg := "文章生成完成"
	if data.Mock {
		msg = "已使用本地结构化示例生成"
	} else if data.Cached {
		msg = "已复用之前生成的文章"
	}
	httpx.OKMsg(c, msg, data)
}

func (h *Handler) ListAssets(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	items, err := h.svc.ListAssets(c.Request.Context(), userID)
	if err != nil {
		h.writeErr(c, err, "加载素材库失败")
		return
	}
	httpx.OKMsg(c, "查询成功", gin.H{"assets": items})
}

func (h *Handler) UploadAsset(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	c.Request.Body = http.MaxBytesReader(
		c.Writer,
		c.Request.Body,
		MaxAssetUploadBytes+(1<<20),
	)
	file, err := c.FormFile("file")
	if err != nil {
		file, err = c.FormFile("media")
	}
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "too large") {
			httpx.Fail(c, httpx.CodeBadRequest, "图片不能超过 8MB")
			return
		}
		httpx.Fail(c, httpx.CodeBadRequest, "请选择要上传的图片")
		return
	}
	data, err := h.svc.UploadAsset(c.Request.Context(), userID, file)
	if err != nil {
		h.writeErr(c, err, "上传素材失败")
		return
	}
	msg := "素材上传成功"
	if data.Status == AssetStatusMock {
		msg = "模拟上传成功"
	}
	httpx.OKMsg(c, msg, data)
}

func (h *Handler) SanitizeHTML(c *gin.Context) {
	if _, ok := middleware.GetUserID(c); !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req SanitizeHTMLRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "HTML 参数格式不正确")
		return
	}
	cleaned, err := h.svc.SanitizeHTML(c.Request.Context(), req.HTML)
	if err != nil {
		h.writeErr(c, err, "HTML 清洗失败")
		return
	}
	httpx.OKMsg(c, "HTML 清洗完成", SanitizeHTMLResponse{HTML: cleaned})
}

func (h *Handler) ListDrafts(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	items, err := h.svc.ListDrafts(c.Request.Context(), userID, 0)
	if err != nil {
		h.writeErr(c, err, "加载草稿记录失败")
		return
	}
	httpx.OKMsg(c, "查询成功", DraftListResponse{Drafts: items})
}

func (h *Handler) CreateDraft(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req SaveDraftRequest
	if err := h.bindDraft(c, &req); err != nil {
		return
	}
	data, err := h.svc.CreateDraft(c.Request.Context(), userID, req)
	if err != nil {
		h.writeErr(c, err, "保存草稿失败")
		return
	}
	httpx.OKMsg(c, "草稿已保存", data)
}

func (h *Handler) GetDraft(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	data, err := h.svc.GetDraft(
		c.Request.Context(),
		userID,
		c.Param("draftId"),
	)
	if err != nil {
		h.writeErr(c, err, "加载草稿失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) UpdateDraft(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	var req SaveDraftRequest
	if err := h.bindDraft(c, &req); err != nil {
		return
	}
	data, err := h.svc.UpdateDraft(
		c.Request.Context(),
		userID,
		c.Param("draftId"),
		req,
	)
	if err != nil {
		h.writeErr(c, err, "保存草稿失败")
		return
	}
	httpx.OKMsg(c, "草稿已保存", data)
}

func (h *Handler) DeleteDraft(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	if err := h.svc.DeleteDraft(
		c.Request.Context(),
		userID,
		c.Param("draftId"),
	); err != nil {
		h.writeErr(c, err, "删除草稿失败")
		return
	}
	httpx.OKMsg(c, "草稿已删除", nil)
}

func (h *Handler) ListGenerations(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	items, err := h.svc.ListGenerations(c.Request.Context(), userID, 0)
	if err != nil {
		h.writeErr(c, err, "加载生成记录失败")
		return
	}
	httpx.OKMsg(c, "查询成功", GenerationListResponse{Generations: items})
}

func (h *Handler) GetGeneration(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	data, err := h.svc.GetGeneration(
		c.Request.Context(),
		userID,
		c.Param("generationId"),
	)
	if err != nil {
		h.writeErr(c, err, "加载生成记录失败")
		return
	}
	httpx.OKMsg(c, "查询成功", data)
}

func (h *Handler) DeleteGeneration(c *gin.Context) {
	userID, ok := middleware.GetUserID(c)
	if !ok {
		httpx.Unauthorized(c, "请先登录")
		return
	}
	if err := h.svc.DeleteGeneration(
		c.Request.Context(),
		userID,
		c.Param("generationId"),
	); err != nil {
		h.writeErr(c, err, "删除生成记录失败")
		return
	}
	httpx.OKMsg(c, "生成记录已删除", nil)
}

func (h *Handler) bindDraft(c *gin.Context, req *SaveDraftRequest) error {
	c.Request.Body = http.MaxBytesReader(
		c.Writer,
		c.Request.Body,
		MaxHTMLBytes+(1<<20),
	)
	if err := c.ShouldBindJSON(req); err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "too large") {
			httpx.Fail(c, httpx.CodeBadRequest, "草稿正文过大，请精简内容后再保存")
			return err
		}
		httpx.Fail(c, httpx.CodeBadRequest, "草稿参数格式不正确")
		return err
	}
	return nil
}

func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, err.Error())
	case errors.Is(err, ErrInvalidInput),
		errors.Is(err, ErrExternalImage),
		errors.Is(err, ErrInvalidAIOutput),
		errors.Is(err, ErrWeChatUploadFailed):
		httpx.Fail(c, httpx.CodeBadRequest, err.Error())
	case errors.Is(err, ai.ErrProviderNotConfigured):
		httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务尚未配置，请联系管理员")
	case errors.Is(err, membership.ErrFeatureRequired):
		httpx.Fail(c, httpx.CodeForbidden, err.Error())
	case errors.Is(err, ai.ErrProviderUnavailable),
		strings.Contains(strings.ToLower(err.Error()), "deepseek"):
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeServiceUnavailable, "AI 服务暂时不可用，请稍后重试")
	default:
		message := strings.TrimSpace(err.Error())
		if message == "" {
			message = fallback
		}
		slog.Error(fallback, "err", err)
		httpx.Fail(c, httpx.CodeBadRequest, truncateRunes(message, 500))
	}
}
