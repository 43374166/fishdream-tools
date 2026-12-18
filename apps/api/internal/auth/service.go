package auth

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"time"

	"gorm.io/gorm"

	// 领域包与平台包同名，显式取别名，避免阅读歧义。
	platformauth "FishDreamGo/internal/platform/auth"
	"FishDreamGo/internal/platform/config"
)

// 领域错误：由 handler 映射为业务码，service 不感知 HTTP。
//
// 说明：登录失败的几种情形（用户名或密码错误 / 账号停用 / 失败次数过多）
// 直接复用 platformauth 的错误值，避免两处文案漂移；「用户不存在」与
// 「密码错误」共用同一个错误，杜绝账号枚举。
var (
	// ErrNotReady 认证组件尚未注入（启动装配异常）
	ErrNotReady = errors.New("服务尚未就绪，请稍后重试")
	// ErrTokenIssue 令牌签发失败
	ErrTokenIssue = errors.New("生成令牌失败")
	// ErrWXNotConfigured 微信登录未配置（缺 AppID / AppSecret）
	ErrWXNotConfigured = errors.New("微信登录未配置")
	// ErrInvalidInput 入参或下游调用不满足业务规则（handler 剥离前缀后原样展示）
	ErrInvalidInput = errors.New("参数不合法")
	// ErrInternal 服务端内部错误（数据库异常等），详情只进日志
	ErrInternal = errors.New("登录失败，请稍后重试")
	// ErrMissingRefreshToken 缺少 Authorization 头（由 handler 直接使用）
	ErrMissingRefreshToken = errors.New("缺少 refresh token")
	// ErrRefreshTokenInvalid 刷新令牌无效、已过期或类型不是 refresh
	ErrRefreshTokenInvalid = errors.New("refresh token 无效或已过期，请重新登录")
	// ErrAdminOnly 账号密码正确，但不具备后台超级管理员身份
	ErrAdminOnly = errors.New("该账号不是后台管理员，无权登录后台管理")
)

// bearerPrefix 令牌前缀：登录响应中的令牌都带该前缀（前端原样回传）。
const bearerPrefix = "Bearer "

// wxTimeout 微信下游调用超时（原实现使用无超时的 http.Get，下游卡住会挂死 handler）。
const wxTimeout = 8 * time.Second

// wxDefaultEndpoint 微信 jscode2session 地址（可由 service 字段替换，便于测试）。
const wxDefaultEndpoint = "https://api.weixin.qq.com/sns/jscode2session"

// badRequest 包装为「入参 / 下游调用」类错误；handler 会剥离前缀后原样返回给前端。
func badRequest(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInvalidInput, fmt.Sprintf(format, args...))
}

// internal 包装服务端内部错误：详情只进日志，对外给出安全文案。
func internal(msg string, err error) error {
	slog.Error("认证领域内部错误", "msg", msg, "err", err)
	return ErrInternal
}

// tokenIssue 令牌签发失败：详情进日志，对外固定文案（与旧实现一致）。
func tokenIssue(err error) error {
	slog.Error("签发令牌失败", "err", err)
	return ErrTokenIssue
}

// Service 认证领域业务编排：账号密码登录、微信登录、刷新令牌。
//
// 口令校验（bcrypt + 失败锁定）与令牌签发（HS256 / typ 区分）全部委托给
// internal/platform/auth，本层只做流程编排，不重复实现任何加密或 JWT 逻辑。
type Service struct {
	authenticator *platformauth.Authenticator
	manager       *platformauth.Manager
	weChat        config.WeChatConfig
	adminRoleKey  string
	// db 仅用于微信首登时在 sys_users 建档（平台层未提供该能力）
	db *gorm.DB

	// httpClient / wxEndpoint 允许测试替换微信下游，生产使用默认值。
	httpClient *http.Client
	wxEndpoint string
}

// NewService 创建认证领域服务。
func NewService(db *gorm.DB, authenticator *platformauth.Authenticator, manager *platformauth.Manager, weChat config.WeChatConfig, adminRoleKey string) *Service {
	if strings.TrimSpace(adminRoleKey) == "" {
		adminRoleKey = "superadmin"
	}
	return &Service{
		authenticator: authenticator,
		manager:       manager,
		weChat:        weChat,
		adminRoleKey:  strings.TrimSpace(adminRoleKey),
		db:            db,
		httpClient:    &http.Client{Timeout: wxTimeout},
		wxEndpoint:    wxDefaultEndpoint,
	}
}

// NewServiceFromDeps 按依赖装配认证领域服务（路由注册入口）。
func NewServiceFromDeps(deps Deps) *Service {
	return NewService(deps.DB, deps.Authenticator, deps.Manager, deps.WeChat, deps.SuperAdminRoleKey)
}

// Login 账号密码登录：校验口令 → 签发令牌对 → 记录最后登录时间。
//
// 返回的错误与 platformauth 的错误值保持同一套语义：
// ErrInvalidCredentials（用户不存在与密码错误同一文案）、ErrUserDisabled、
// ErrTooManyFailures，由 handler 统一映射为业务码。
func (s *Service) Login(ctx context.Context, req LoginRequest) (*TokenData, error) {
	if s.authenticator == nil || s.manager == nil {
		return nil, ErrNotReady
	}

	user, err := s.authenticator.Authenticate(ctx, req.Username, req.Password)
	if err != nil {
		// 领域错误直接透传：handler 负责映射业务码，service 不感知 HTTP
		return nil, err
	}

	pair, err := s.manager.Issue(user.ID)
	if err != nil {
		return nil, tokenIssue(err)
	}
	// 最后登录时间更新失败不影响登录结果（平台层内部只记日志）
	s.authenticator.TouchLastLogin(ctx, user.ID)

	return newTokenData(pair, user.ID, user.Username), nil
}

// AdminLogin 后台专用登录：密码校验通过后，还必须具备超级管理员角色才签发令牌。
func (s *Service) AdminLogin(ctx context.Context, req LoginRequest) (*TokenData, error) {
	if s.authenticator == nil || s.manager == nil {
		return nil, ErrNotReady
	}
	user, err := s.authenticator.Authenticate(ctx, req.Username, req.Password)
	if err != nil {
		return nil, err
	}
	allowed, err := s.hasAdminRole(ctx, user.ID)
	if err != nil {
		return nil, internal("校验后台管理员身份失败", err)
	}
	if !allowed {
		return nil, ErrAdminOnly
	}
	pair, err := s.manager.Issue(user.ID)
	if err != nil {
		return nil, tokenIssue(err)
	}
	s.authenticator.TouchLastLogin(ctx, user.ID)
	return newTokenData(pair, user.ID, user.Username), nil
}

func (s *Service) hasAdminRole(ctx context.Context, userID int) (bool, error) {
	if s.db == nil {
		return false, ErrNotReady
	}
	var count int64
	err := s.db.WithContext(ctx).
		Table("sys_user_role AS ur").
		Joins("JOIN sys_role AS r ON r.role_id = ur.role_id").
		Where(
			"ur.user_id = ? AND r.role_key = ? AND r.status = '0' AND r.del_flag = '0'",
			userID,
			s.adminRoleKey,
		).
		Count(&count).Error
	return count > 0, err
}

// WXLogin 微信小程序登录：code 换 openid → 查找或建档 → 签发令牌对。
func (s *Service) WXLogin(ctx context.Context, req WXLoginRequest) (*TokenData, error) {
	if !s.weChat.Enabled() {
		return nil, ErrWXNotConfigured
	}
	if s.manager == nil {
		return nil, ErrNotReady
	}
	if strings.TrimSpace(req.Code) == "" {
		return nil, badRequest("缺少 code 参数")
	}

	openID, err := s.exchangeCode(ctx, req.Code)
	if err != nil {
		return nil, err
	}

	// 落库前兜底：数据库未注入（装配异常）时给出明确错误，而不是空指针崩溃
	if s.db == nil {
		return nil, ErrNotReady
	}
	userID, err := s.findOrCreateWXUser(ctx, openID)
	if err != nil {
		return nil, err
	}

	pair, err := s.manager.Issue(userID)
	if err != nil {
		return nil, tokenIssue(err)
	}
	// 微信登录没有用户名，不输出 username 键（与旧实现一致）
	return newTokenData(pair, userID, ""), nil
}

// RefreshToken 用刷新令牌换取新的令牌对。
//
// 安全约定：必须使用 typ=refresh 的令牌；access token 调本接口会被
// platformauth.Manager.Parse 拒绝（原实现复用 ParseToken，任意 access token
// 都能当 refresh token 用）。
func (s *Service) RefreshToken(_ context.Context, refreshToken string) (*RefreshData, error) {
	if s.manager == nil {
		return nil, ErrNotReady
	}
	claims, err := s.manager.Parse(refreshToken, platformauth.TokenRefresh)
	if err != nil {
		return nil, ErrRefreshTokenInvalid
	}

	pair, err := s.manager.Issue(claims.UserID)
	if err != nil {
		return nil, tokenIssue(err)
	}
	return newRefreshData(pair), nil
}

// newTokenData 组装登录响应载荷（纯函数，便于单测）。
func newTokenData(pair *platformauth.TokenPair, userID int, username string) *TokenData {
	return &TokenData{
		AccessToken:  bearerPrefix + pair.AccessToken,
		RefreshToken: bearerPrefix + pair.RefreshToken,
		Token:        bearerPrefix + pair.AccessToken,
		UserID:       userID,
		Username:     username,
	}
}

// newRefreshData 组装续签响应载荷（纯函数，便于单测）。
func newRefreshData(pair *platformauth.TokenPair) *RefreshData {
	return &RefreshData{
		AccessToken:  bearerPrefix + pair.AccessToken,
		RefreshToken: bearerPrefix + pair.RefreshToken,
		Token:        bearerPrefix + pair.AccessToken,
	}
}

// exchangeCode 用 js_code 换取 openid。
func (s *Service) exchangeCode(ctx context.Context, code string) (string, error) {
	q := url.Values{}
	q.Set("appid", s.weChat.AppID)
	q.Set("secret", s.weChat.AppSecret)
	q.Set("js_code", strings.TrimSpace(code))
	q.Set("grant_type", "authorization_code")

	endpoint := s.wxEndpoint
	if endpoint == "" {
		endpoint = wxDefaultEndpoint
	}
	client := s.httpClient
	if client == nil {
		client = &http.Client{Timeout: wxTimeout}
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint+"?"+q.Encode(), nil)
	if err != nil {
		return "", badRequest("构建请求失败")
	}
	resp, err := client.Do(req)
	if err != nil {
		return "", badRequest("微信服务不可用，请稍后重试")
	}
	defer func() { _ = resp.Body.Close() }()

	// 限制读取长度：下游异常返回超大响应时不会放大内存占用
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 64<<10))
	if err != nil {
		return "", badRequest("读取微信响应失败")
	}
	var wx WXSessionResponse
	if err := json.Unmarshal(raw, &wx); err != nil {
		return "", badRequest("解析微信响应失败")
	}
	if wx.ErrCode != 0 {
		return "", badRequest("微信登录失败(%d): %s", wx.ErrCode, wx.ErrMsg)
	}
	if wx.OpenID == "" {
		return "", badRequest("微信未返回 openid")
	}
	return wx.OpenID, nil
}

// findOrCreateWXUser 以 wx_<openid> 作为用户名在 sys_users 中查找或创建用户。
//
// 小程序用户没有密码，写入一个不可登录的随机口令哈希（复用平台层的
// HashPassword，代价因子与账号密码登录一致）。
func (s *Service) findOrCreateWXUser(ctx context.Context, openID string) (int, error) {
	username := "wx_" + openID
	var id int
	err := s.db.WithContext(ctx).Table("sys_users").
		Where("username = ?", username).Limit(1).Pluck("id", &id).Error
	if err == nil && id > 0 {
		return id, nil
	}
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return 0, internal("查询微信用户失败", err)
	}

	randomPwd, err := s.hashRandomPassword(openID)
	if err != nil {
		return 0, internal("生成随机口令失败", err)
	}
	row := map[string]interface{}{
		"username": username,
		"password": randomPwd,
		"status":   1,
	}
	if err := s.db.WithContext(ctx).Table("sys_users").Create(row).Error; err != nil {
		// 并发首登可能已被其它请求创建，重新查询
		if e2 := s.db.WithContext(ctx).Table("sys_users").
			Where("username = ?", username).Limit(1).Pluck("id", &id).Error; e2 == nil && id > 0 {
			return id, nil
		}
		return 0, internal("创建微信用户失败", err)
	}
	if err := s.db.WithContext(ctx).Table("sys_users").
		Where("username = ?", username).Limit(1).Pluck("id", &id).Error; err != nil {
		return 0, internal("查询微信用户失败", err)
	}
	return id, nil
}

// hashRandomPassword 生成微信用户的随机口令哈希。
func (s *Service) hashRandomPassword(openID string) (string, error) {
	plain := fmt.Sprintf("wx-%s-%d", openID, time.Now().UnixNano())
	if s.authenticator != nil {
		return s.authenticator.HashPassword(plain)
	}
	return "", ErrNotReady
}
