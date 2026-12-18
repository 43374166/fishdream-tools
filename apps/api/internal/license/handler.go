package license

import (
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"

	"FishDreamGo/internal/middleware"
	"FishDreamGo/internal/platform/httpx"
	"FishDreamGo/internal/utils"
)

// Handler 激活码 HTTP 层：只做参数解析、鉴权上下文读取与响应封装。
//
// 响应形状是前端硬契约（md2card/src/api/License/index.ts）：
//   - 签发：{"code":200,"msg":"签发成功","data":{"licenseCode":...,"payload":...,"record":{...}}}
//   - 列表：{"code":200,"msg":"查询成功","rows":[...],"total":N}
//   - 验签：{"code":200,"msg":"验签通过"/"验签未通过","data":{"valid":...}}
//   - 公钥：{"code":200,"msg":"查询成功","data":{...}}
//   - 失败：HTTP 200 + 业务码（400/404/500/503）+ msg，前端按 body.code 判定成功与否
type Handler struct {
	svc *Service
}

// NewHandler 创建激活码 HTTP 处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// allowedOrderColumns 排序字段白名单：请求参数直接进 ORDER BY 会造成列名注入。
// 与 controllers/helpers.go 的 allowedLicenseOrderColumns 保持一致（含 create_time 的两种写法）。
var allowedOrderColumns = map[string]string{
	"id":          "id",
	"buyer":       "buyer",
	"machine":     "machine",
	"issued":      "issued",
	"expires":     "expires",
	"create_time": "create_time",
	"createTime":  "create_time",
}

// resolveOrderBy 把 orderByColumn 映射为白名单列名，未命中回落 id。
func resolveOrderBy(raw string) string {
	if col, ok := allowedOrderColumns[strings.TrimSpace(raw)]; ok {
		return col
	}
	return "id"
}

// resolveSortOrder 只允许 ASC/DESC，默认降序。
func resolveSortOrder(isAsc string) string {
	if strings.EqualFold(strings.TrimSpace(isAsc), "asc") {
		return "ASC"
	}
	return "DESC"
}

// Issue 签发激活码
// @Router /license/issue [post]
func (h *Handler) Issue(c *gin.Context) {
	// 签发人仅用于留痕：路由已要求鉴权，取不到时记 0
	userID, _ := middleware.GetUserID(c)

	var params IssueParams
	if err := c.ShouldBindJSON(&params); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数绑定失败: "+err.Error())
		return
	}

	res, err := h.svc.Issue(c.Request.Context(), IssueInput{
		UserID:  userID,
		Buyer:   params.Buyer,
		Name:    params.Name,
		Machine: params.Machine,
		Issued:  params.Issued,
		Expires: params.Expires,
		Days:    params.Days,
		Remark:  params.Remark,
	})
	if err != nil {
		h.writeErr(c, err, "签发失败")
		return
	}
	httpx.OKMsg(c, "签发成功", res)
}

// List 查询签发记录
//
// ⚠️ 记录绑定签发人：只返回当前登录用户签发的记录（user_id 来自令牌，不接受前端传参），
// 否则任何有 license:* 权限的账号都能看到别人的客户名单。
//
// @Router /license/list [get]
func (h *Handler) List(c *gin.Context) {
	page := httpx.ParsePage(c, 10, 200)

	// 路由已要求鉴权；取不到用户时不加限制（与历史行为一致，仅兜底）
	userID, _ := middleware.GetUserID(c)

	res, err := h.svc.List(c.Request.Context(), ListQuery{
		PageNum:   page.PageNum,
		PageSize:  page.PageSize,
		UserID:    userID,
		Buyer:     strings.TrimSpace(c.Query("buyer")),
		Machine:   utils.NormalizeMachine(c.Query("machine")),
		Keyword:   strings.TrimSpace(c.Query("keyword")),
		StartTime: strings.TrimSpace(c.Query("startTime")),
		EndTime:   strings.TrimSpace(c.Query("endTime")),
		OrderBy:   resolveOrderBy(c.DefaultQuery("orderByColumn", "id")),
		SortOrder: resolveSortOrder(c.DefaultQuery("isAsc", "desc")),
	})
	if err != nil {
		slog.Error("查询签发记录失败", "err", err)
		httpx.Fail(c, httpx.CodeServerError, "查询签发记录失败")
		return
	}
	httpx.Page(c, res.Rows, res.Total)
}

// Delete 删除签发记录
// @Router /license/{id} [delete]
func (h *Handler) Delete(c *gin.Context) {
	if err := h.svc.Delete(c.Request.Context(), c.Param("id")); err != nil {
		h.writeErr(c, err, "删除失败")
		return
	}
	// 历史形状：成功但无数据时 body 只有 code/msg
	c.JSON(http.StatusOK, gin.H{"code": httpx.CodeOK, "msg": "删除成功"})
}

// Verify 服务端验签（自检 / 售后排查用）
// @Router /license/verify [post]
func (h *Handler) Verify(c *gin.Context) {
	var params struct {
		Code string `json:"code" binding:"required"`
	}
	if err := c.ShouldBindJSON(&params); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "参数绑定失败: "+err.Error())
		return
	}

	res, err := h.svc.Verify(params.Code)
	if err != nil {
		h.writeErr(c, err, "验签失败")
		return
	}
	msg := "验签未通过"
	if res.Valid {
		msg = "验签通过"
	}
	httpx.OKMsg(c, msg, res)
}

// PublicKey 查询当前签发公钥（公钥可公开，用于核对是否与验证方内置公钥一致）
// @Router /license/public-key [get]
func (h *Handler) PublicKey(c *gin.Context) {
	info, err := h.svc.PublicKey()
	switch {
	case err == nil:
		httpx.OKMsg(c, "查询成功", info)
	case errors.Is(err, ErrKeyUnavailable):
		// 私钥未配置：属配置问题，仍返回 200 + 可读原因（data.error）
		httpx.OKMsg(c, "签发私钥未就绪", info)
	default:
		slog.Error("导出签发公钥失败", "err", err)
		httpx.OKMsg(c, "导出公钥失败", info)
	}
}

// writeErr 把领域错误映射为业务码（统一 HTTP 200 + code，符合前端契约）。
func (h *Handler) writeErr(c *gin.Context, err error, fallback string) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.Fail(c, httpx.CodeNotFound, "未找到对应的签发记录")
	case errors.Is(err, ErrInvalidID):
		httpx.Fail(c, httpx.CodeBadRequest, "无效的ID格式")
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, domainMsg(err, ErrInvalidInput))
	case errors.Is(err, ErrKeyUnavailable):
		// 只回传可读原因（未配置 / 格式错误），绝不回传密钥内容
		httpx.Fail(c, httpx.CodeServiceUnavailable, "签发失败："+domainMsg(err, ErrKeyUnavailable))
	case errors.Is(err, ErrRecordSave):
		slog.Error("签发成功但记录入库失败", "err", err)
		httpx.Fail(c, httpx.CodeServerError, ErrRecordSave.Error())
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
