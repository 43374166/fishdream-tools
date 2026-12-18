package auth

import (
	"errors"
	"log/slog"
	"strings"

	"github.com/gin-gonic/gin"

	platformauth "FishDreamGo/internal/platform/auth"
	"FishDreamGo/internal/platform/cryptoutil"
	"FishDreamGo/internal/platform/httpx"
)

// Handler 认证领域 HTTP 层：只做参数解析与响应封装。
//
// 响应形状是前端硬契约：
//   - 登录成功：{"code":200,"msg":"登录成功","data":{"accessToken":"Bearer ...","refreshToken":"Bearer ...","userId":N,"token":"Bearer ...","username":"..."}}
//   - 登录失败：HTTP 200 + 业务码（400 参数错误/凭据错误、403 停用或锁定、500 内部错误）+ msg。
//     登录失败**不能**返回 HTTP 4xx/5xx，否则前端会按「登录已过期」处理并跳转。
type Handler struct {
	svc *Service
	// keys 登录口令传输加密的密钥环；为 nil 时只接受明文口令（仅测试/降级场景）
	keys *cryptoutil.Keyring
	// requireEncrypted 为 true 时拒绝明文口令（LOGIN_ENCRYPT_REQUIRED=true）。
	// 默认 false：前端在公钥取不到时会降级为明文，硬性拒绝会把用户挡在门外。
	requireEncrypted bool
}

// NewHandler 创建认证领域 HTTP 处理器。
func NewHandler(svc *Service) *Handler { return &Handler{svc: svc} }

// WithKeyring 注入登录加密密钥环（链式调用，便于测试时省略）。
func (h *Handler) WithKeyring(k *cryptoutil.Keyring) *Handler {
	h.keys = k
	return h
}

// WithEncryptRequired 设置是否拒绝明文口令。
func (h *Handler) WithEncryptRequired(required bool) *Handler {
	h.requireEncrypted = required
	return h
}

// LoginKey 下发登录口令加密用的公钥
// @Summary 获取登录加密公钥
// @Tags 认证
// @Success 200 {object} httpx.Response
// @Router /auth/login-key [post]
func (h *Handler) LoginKey(c *gin.Context) {
	if h.keys == nil {
		// 密钥环未启用：明确告知前端「本次用明文」，避免前端拿着空公钥去加密
		httpx.OKMsg(c, "未启用登录加密", LoginKeyData{Algorithm: "none"})
		return
	}
	keyID, pubPEM := h.keys.PublicKey()
	httpx.OKMsg(c, "获取登录公钥成功", LoginKeyData{
		KeyId:     keyID,
		PublicKey: pubPEM,
		Algorithm: "RSA-2048/PKCS1v15",
		ExpiresIn: int(h.keys.RotateInterval().Seconds()),
	})
}

// Login 账号密码登录
// @Summary 账号密码登录
// @Tags 认证
// @Accept json
// @Param request body LoginRequest true "登录参数"
// @Success 200 {object} httpx.Response
// @Router /auth/login [post]
func (h *Handler) Login(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}

	password, ok := h.resolvePassword(c, &req)
	if !ok {
		return
	}
	req.Password = password

	data, err := h.svc.Login(c.Request.Context(), req)
	if err != nil {
		h.writeErr(c, err)
		return
	}
	httpx.OKMsg(c, "登录成功", data)
}

// AdminLogin 后台管理员专用登录。
func (h *Handler) AdminLogin(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return
	}
	password, ok := h.resolvePassword(c, &req)
	if !ok {
		return
	}
	req.Password = password
	data, err := h.svc.AdminLogin(c.Request.Context(), req)
	if err != nil {
		h.writeErr(c, err)
		return
	}
	httpx.OKMsg(c, "登录成功", data)
}

// resolvePassword 把请求里的口令还原成明文。
//
// 密文走密钥环解密；明文原样返回，但会在生产环境打一条 warn —— 这不是错误，
// 而是让「还有调用方没升级」这件事在日志里可见，便于逐步收敛到全密文。
//
// 注意：一律不改动返回值之外的状态，失败时直接写出业务响应并返回 ok=false。
func (h *Handler) resolvePassword(c *gin.Context, req *LoginRequest) (string, bool) {
	if !req.IsEncrypted() {
		if h.keys != nil && h.requireEncrypted {
			// 全部调用方都已升级后才该打开这个开关
			slog.Warn("拒绝了明文口令登录（LOGIN_ENCRYPT_REQUIRED=true）", "username", req.Username)
			httpx.Fail(c, httpx.CodeBadRequest, "请刷新页面后重新登录")
			return "", false
		}
		if h.keys != nil {
			slog.Warn("登录口令为明文，建议前端升级为加密提交",
				"path", c.FullPath(), "username", req.Username)
		}
		return req.Password, true
	}

	if h.keys == nil {
		// 前端加密了但服务端没启用密钥环：属于配置不一致，给出可操作的文案
		httpx.Fail(c, httpx.CodeServerError, "服务端未启用登录加密，请降级为明文提交或联系管理员")
		return "", false
	}
	if len(req.Password) > maxCiphertextLen {
		httpx.Fail(c, httpx.CodeBadRequest, "请求参数错误")
		return "", false
	}

	plain, err := h.keys.Decrypt(req.KeyId, req.Password)
	if err != nil {
		switch {
		case errors.Is(err, cryptoutil.ErrUnknownKey):
			// 密钥已轮换（用户登录页开了太久）。前端收到这个文案会重新取公钥并重试一次。
			httpx.Fail(c, httpx.CodeBadRequest, "登录加密密钥已刷新，请重新提交")
		default:
			slog.Warn("登录口令解密失败", "key_id", req.KeyId, "err", err)
			httpx.Fail(c, httpx.CodeBadRequest, "登录参数解密失败，请刷新页面后重试")
		}
		return "", false
	}
	return plain, true
}

// maxCiphertextLen 密文长度上限：2048 位 RSA 的 base64 密文固定 344 字符，
// 留足余量但要挡住「拿超大 body 来消耗 CPU」的请求。
const maxCiphertextLen = 4096

// WXLogin 微信小程序登录
// @Summary 微信登录
// @Tags 认证
// @Accept json
// @Param request body WXLoginRequest true "微信登录参数"
// @Success 200 {object} httpx.Response
// @Router /auth/wx-login [post]
func (h *Handler) WXLogin(c *gin.Context) {
	var req WXLoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		httpx.Fail(c, httpx.CodeBadRequest, "缺少 code 参数")
		return
	}

	data, err := h.svc.WXLogin(c.Request.Context(), req)
	if err != nil {
		h.writeErr(c, err)
		return
	}
	httpx.OKMsg(c, "登录成功", data)
}

// RefreshToken 用刷新令牌换取新的访问令牌。
//
// 缺少或无效的 refresh token 依旧返回 HTTP 401（前端据此重新登录），
// 与旧实现一致；access token 不能用于本接口。
//
// @Summary 刷新token
// @Tags 认证
// @Success 200 {object} httpx.Response
// @Router /auth/refresh-token [post]
func (h *Handler) RefreshToken(c *gin.Context) {
	raw := trimBearer(c.GetHeader("Authorization"))
	if raw == "" {
		httpx.Unauthorized(c, ErrMissingRefreshToken.Error())
		return
	}

	data, err := h.svc.RefreshToken(c.Request.Context(), raw)
	if err != nil {
		if errors.Is(err, ErrRefreshTokenInvalid) {
			httpx.Unauthorized(c, ErrRefreshTokenInvalid.Error())
			return
		}
		h.writeErr(c, err)
		return
	}
	httpx.OKMsg(c, "续签token成功", data)
}

// writeErr 把领域错误映射为业务码（统一 HTTP 200 + code，符合前端契约）。
func (h *Handler) writeErr(c *gin.Context, err error) {
	switch {
	case errors.Is(err, platformauth.ErrTooManyFailures):
		httpx.Fail(c, httpx.CodeForbidden, "登录失败次数过多，请稍后再试")
	case errors.Is(err, platformauth.ErrUserDisabled):
		httpx.Fail(c, httpx.CodeForbidden, "账号已停用，请联系管理员")
	case errors.Is(err, ErrAdminOnly):
		httpx.Fail(c, httpx.CodeForbidden, ErrAdminOnly.Error())
	case errors.Is(err, platformauth.ErrInvalidCredentials):
		// 用户不存在与密码错误共用同一文案：不透露账号是否存在
		httpx.Fail(c, httpx.CodeBadRequest, "用户名或密码错误")
	case errors.Is(err, ErrNotReady):
		httpx.Fail(c, httpx.CodeServerError, ErrNotReady.Error())
	case errors.Is(err, ErrWXNotConfigured):
		httpx.Fail(c, httpx.CodeServiceUnavailable, ErrWXNotConfigured.Error())
	case errors.Is(err, ErrInvalidInput):
		httpx.Fail(c, httpx.CodeBadRequest, domainMsg(err, ErrInvalidInput))
	case errors.Is(err, ErrTokenIssue):
		httpx.Fail(c, httpx.CodeServerError, ErrTokenIssue.Error())
	default:
		slog.Error("认证接口处理失败", "path", c.FullPath(), "err", err)
		httpx.Fail(c, httpx.CodeServerError, ErrInternal.Error())
	}
}

// domainMsg 去掉领域错误前缀，得到可直接展示的文案。
func domainMsg(err error, prefix error) string {
	return strings.TrimPrefix(err.Error(), prefix.Error()+": ")
}

// trimBearer 去掉 "Bearer " 前缀（大小写不敏感，与 middleware 的处理一致）。
func trimBearer(raw string) string {
	raw = strings.TrimSpace(raw)
	if len(raw) > 7 && strings.EqualFold(raw[:7], "Bearer ") {
		return strings.TrimSpace(raw[7:])
	}
	return raw
}
