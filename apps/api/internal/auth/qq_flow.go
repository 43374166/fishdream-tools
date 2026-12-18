package auth

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net/url"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"FishDreamGo/internal/membership"
	platformauth "FishDreamGo/internal/platform/auth"
)

const (
	qqQRTTL           = 5 * time.Minute
	qqQRAuthorizedTTL = 2 * time.Minute
)

var (
	ErrQQNotConfigured   = errors.New("QQ 登录尚未配置或未启用，请联系管理员")
	ErrQQStateInvalid    = errors.New("QQ 登录请求已失效，请重新发起")
	ErrQQTicketInvalid   = errors.New("QQ 登录凭证无效或已过期")
	ErrQQQRInvalid       = errors.New("QQ 扫码登录请求无效或已过期")
	ErrQQAccountDisabled = errors.New("该 QQ 绑定的账号已停用，请联系管理员")
	ErrQQAlreadyBound    = errors.New("该 QQ 已绑定其他账号")
	ErrQQHasOtherBinding = errors.New("当前账号已绑定其他 QQ，请先解绑")
	ErrQQAutoUnbind      = errors.New("通过 QQ 自动创建的账号不能解绑 QQ，否则将无法登录")
)

type QQAuthorizeRequest struct {
	From string `json:"from"`
}

type QQAuthorizeResponse struct {
	AuthorizeURL string `json:"authorizeUrl"`
}

type QQQRCreateRequest struct {
	From string `json:"from"`
}

type QQQRCreateResponse struct {
	SessionID    string    `json:"sessionId"`
	PollSecret   string    `json:"pollSecret"`
	AuthorizeURL string    `json:"authorizeUrl"`
	ExpiresAt    time.Time `json:"expiresAt"`
}

type QQQRStatusRequest struct {
	SessionID  string `json:"sessionId" binding:"required"`
	PollSecret string `json:"pollSecret" binding:"required"`
}

type QQQRStatusResponse struct {
	Status       string     `json:"status"`
	ExpiresAt    time.Time  `json:"expiresAt"`
	Token        *TokenData `json:"token,omitempty"`
	RedirectPath string     `json:"redirectPath,omitempty"`
	ErrorCode    string     `json:"errorCode,omitempty"`
	Message      string     `json:"message,omitempty"`
}

type QQCallbackResult struct {
	IsQR         bool
	IsBind       bool
	Ticket       string
	RedirectPath string
}

type consumedOAuthState struct {
	RedirectPath string
	QRSessionID  string
	Mode         string
	UserID       int64
}

type QQExchangeRequest struct {
	Ticket string `json:"ticket" binding:"required"`
}

type QQExchangeResponse struct {
	TokenData
	RedirectPath string `json:"redirectPath"`
}

type QQOAuthService struct {
	db            *gorm.DB
	settings      *QQSettingsService
	authenticator *platformauth.Authenticator
	manager       *platformauth.Manager
	membership    *membership.Service
	now           func() time.Time
	clientFactory func(QQRuntimeSettings) *QQClient
}

func NewQQOAuthService(
	db *gorm.DB,
	authenticator *platformauth.Authenticator,
	manager *platformauth.Manager,
	secret string,
) *QQOAuthService {
	return &QQOAuthService{
		db:            db,
		settings:      NewQQSettingsService(db, secret),
		authenticator: authenticator,
		manager:       manager,
		membership:    membership.NewService(db),
		now:           time.Now,
		clientFactory: NewQQClient,
	}
}

func (s *QQOAuthService) SettingsService() *QQSettingsService {
	return s.settings
}

func (s *QQOAuthService) Availability(ctx context.Context) (*QQPublicAvailability, error) {
	return s.settings.PublicAvailability(ctx)
}

func (s *QQOAuthService) Start(
	ctx context.Context,
	from string,
) (*QQAuthorizeResponse, error) {
	runtime, err := s.settings.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	if !runtime.Ready() {
		return nil, ErrQQNotConfigured
	}
	state, err := randomHex(32)
	if err != nil {
		return nil, err
	}
	now := s.now().Unix()
	record := &OAuthState{
		StateHash:    tokenHash(state),
		Provider:     QQProvider,
		Mode:         qqStateModeLogin,
		RedirectPath: sanitizeQQRedirectPath(from),
		ExpiresAt:    now + 600,
		CreatedAt:    now,
	}
	if err := s.db.WithContext(ctx).Create(record).Error; err != nil {
		return nil, fmt.Errorf("保存 QQ 登录状态失败: %w", err)
	}
	client := s.clientFactory(*runtime)
	authorizeURL, err := client.AuthorizeURL(state)
	if err != nil {
		return nil, fmt.Errorf("生成 QQ 授权地址失败: %w", err)
	}
	return &QQAuthorizeResponse{AuthorizeURL: authorizeURL}, nil
}

func (s *QQOAuthService) StartQR(
	ctx context.Context,
	from string,
) (*QQQRCreateResponse, error) {
	runtime, err := s.settings.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	if !runtime.Ready() {
		return nil, ErrQQNotConfigured
	}
	state, err := randomHex(32)
	if err != nil {
		return nil, err
	}
	sessionID, err := randomHex(24)
	if err != nil {
		return nil, err
	}
	pollSecret, err := randomHex(32)
	if err != nil {
		return nil, err
	}
	client := s.clientFactory(*runtime)
	authorizeURL, err := client.AuthorizeURL(state)
	if err != nil {
		return nil, fmt.Errorf("生成 QQ 授权地址失败: %w", err)
	}

	now := s.now()
	expiresAt := now.Add(qqQRTTL)
	redirectPath := sanitizeQQRedirectPath(from)
	stateHash := tokenHash(state)
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&OAuthState{
			StateHash:    stateHash,
			Provider:     QQProvider,
			Mode:         qqStateModeLogin,
			RedirectPath: redirectPath,
			ExpiresAt:    expiresAt.Unix(),
			CreatedAt:    now.Unix(),
		}).Error; err != nil {
			return fmt.Errorf("保存 QQ 登录状态失败: %w", err)
		}
		if err := tx.Create(&QQQRSession{
			ID:             sessionID,
			PollSecretHash: tokenHash(pollSecret),
			StateHash:      stateHash,
			RedirectPath:   redirectPath,
			Status:         qqQRStatusPending,
			ExpiresAt:      expiresAt.Unix(),
			CreatedAt:      now.Unix(),
		}).Error; err != nil {
			return fmt.Errorf("保存 QQ 扫码登录会话失败: %w", err)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &QQQRCreateResponse{
		SessionID:    sessionID,
		PollSecret:   pollSecret,
		AuthorizeURL: authorizeURL,
		ExpiresAt:    expiresAt,
	}, nil
}

func (s *QQOAuthService) StartBind(
	ctx context.Context,
	userID int64,
	from string,
) (*QQAuthorizeResponse, error) {
	if userID <= 0 {
		return nil, ErrNotReady
	}
	runtime, err := s.settings.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	if !runtime.Ready() {
		return nil, ErrQQNotConfigured
	}
	state, err := randomHex(32)
	if err != nil {
		return nil, err
	}
	now := s.now().Unix()
	record := &OAuthState{
		StateHash:    tokenHash(state),
		Provider:     QQProvider,
		Mode:         qqStateModeBind,
		UserID:       userID,
		RedirectPath: sanitizeQQRedirectPath(from),
		ExpiresAt:    now + 600,
		CreatedAt:    now,
	}
	if err := s.db.WithContext(ctx).Create(record).Error; err != nil {
		return nil, fmt.Errorf("保存 QQ 绑定状态失败: %w", err)
	}
	client := s.clientFactory(*runtime)
	authorizeURL, err := client.AuthorizeURL(state)
	if err != nil {
		return nil, fmt.Errorf("生成 QQ 授权地址失败: %w", err)
	}
	return &QQAuthorizeResponse{AuthorizeURL: authorizeURL}, nil
}

func (s *QQOAuthService) UnbindQQForUser(ctx context.Context, userID int64) error {
	if userID <= 0 {
		return ErrNotReady
	}
	var user struct {
		Username string `gorm:"column:username"`
	}
	if err := s.db.WithContext(ctx).Table("sys_users").
		Select("username").
		Where("id = ?", userID).
		Take(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return ErrQQAccountDisabled
		}
		return err
	}
	if isQQAutoCreatedUsername(user.Username) {
		return ErrQQAutoUnbind
	}
	return s.db.WithContext(ctx).
		Where("provider = ? AND user_id = ?", QQProvider, userID).
		Delete(&OAuthBinding{}).Error
}

func (s *QQOAuthService) CompleteLogin(
	ctx context.Context,
	runtime *QQRuntimeSettings,
	code string,
	state string,
) (*QQCallbackResult, error) {
	if runtime == nil || !runtime.Ready() {
		return nil, ErrQQNotConfigured
	}
	consumed, err := s.consumeState(ctx, state)
	if err != nil {
		return nil, err
	}
	result := &QQCallbackResult{
		IsQR:         consumed.QRSessionID != "",
		IsBind:       consumed.Mode == qqStateModeBind,
		RedirectPath: consumed.RedirectPath,
	}
	fail := func(cause error) (*QQCallbackResult, error) {
		if result.IsQR {
			s.failQRSession(ctx, consumed.QRSessionID, qqCallbackErrorCode(cause))
		}
		return result, cause
	}

	client := s.clientFactory(*runtime)
	accessToken, err := client.ExchangeCode(ctx, code)
	if err != nil {
		return fail(err)
	}
	openID, err := client.GetOpenID(ctx, accessToken)
	if err != nil {
		return fail(err)
	}
	profile, profileErr := client.GetUserInfo(ctx, accessToken, openID)
	if profileErr != nil {
		slog.Warn("获取 QQ 用户资料失败，将仅使用 OpenID 登录", "err", profileErr)
		profile = nil
	}
	if result.IsBind {
		if err := s.bindQQUser(ctx, consumed.UserID, openID, profile); err != nil {
			return fail(err)
		}
		return result, nil
	}
	userID, _, err := s.findOrCreateQQUser(ctx, openID, profile)
	if err != nil {
		return fail(err)
	}
	if result.IsQR {
		if err := s.authorizeQRSession(ctx, consumed.QRSessionID, userID); err != nil {
			s.failQRSession(ctx, consumed.QRSessionID, "server")
			return result, err
		}
		return result, nil
	}
	ticket, err := s.createTicket(ctx, userID, consumed.RedirectPath)
	if err != nil {
		return result, err
	}
	result.Ticket = ticket
	return result, nil
}

func (s *QQOAuthService) ExchangeTicket(
	ctx context.Context,
	rawTicket string,
) (*QQExchangeResponse, error) {
	rawTicket = strings.TrimSpace(rawTicket)
	if len(rawTicket) < 16 {
		return nil, ErrQQTicketInvalid
	}
	now := s.now().Unix()
	var (
		userID       int64
		username     string
		redirectPath string
	)
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var ticket OAuthTicket
		if err := tx.Where(
			"ticket_hash = ? AND provider = ? AND consumed_at = 0 AND expires_at > ?",
			tokenHash(rawTicket),
			QQProvider,
			now,
		).First(&ticket).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrQQTicketInvalid
			}
			return err
		}
		if err := tx.Model(&OAuthTicket{}).
			Where("id = ? AND consumed_at = 0", ticket.ID).
			Update("consumed_at", now).Error; err != nil {
			return err
		}
		redirectPath = sanitizeQQRedirectPath(ticket.RedirectPath)
		userID = ticket.UserID
		var user struct {
			Username string `gorm:"column:username"`
			Status   int8   `gorm:"column:status"`
		}
		if err := tx.Table("sys_users").
			Select("username, status").
			Where("id = ?", userID).
			Take(&user).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrQQTicketInvalid
			}
			return err
		}
		if user.Status != 1 {
			return ErrQQAccountDisabled
		}
		username = user.Username
		return nil
	})
	if err != nil {
		return nil, err
	}
	if s.manager == nil {
		return nil, ErrNotReady
	}
	pair, err := s.manager.Issue(int(userID))
	if err != nil {
		return nil, tokenIssue(err)
	}
	return &QQExchangeResponse{
		TokenData:    *newTokenData(pair, int(userID), username),
		RedirectPath: redirectPath,
	}, nil
}

func (s *QQOAuthService) consumeState(
	ctx context.Context,
	rawState string,
) (*consumedOAuthState, error) {
	rawState = strings.TrimSpace(rawState)
	if len(rawState) < 16 {
		return nil, ErrQQStateInvalid
	}
	now := s.now().Unix()
	stateHash := tokenHash(rawState)
	result := &consumedOAuthState{RedirectPath: "/", Mode: qqStateModeLogin}
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var state OAuthState
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where(
			"state_hash = ? AND provider = ? AND consumed_at = 0 AND expires_at > ?",
			stateHash,
			QQProvider,
			now,
		).First(&state).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrQQStateInvalid
			}
			return err
		}
		res := tx.Model(&OAuthState{}).
			Where("id = ? AND consumed_at = 0", state.ID).
			Update("consumed_at", now)
		if res.Error != nil {
			return res.Error
		}
		if res.RowsAffected == 0 {
			return ErrQQStateInvalid
		}
		result.RedirectPath = sanitizeQQRedirectPath(state.RedirectPath)
		if strings.TrimSpace(state.Mode) != "" {
			result.Mode = strings.TrimSpace(state.Mode)
		}
		result.UserID = state.UserID

		if result.Mode != qqStateModeBind {
			var qrSession QQQRSession
			err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
				Where("state_hash = ?", stateHash).
				First(&qrSession).Error
			switch {
			case err == nil:
				if qrSession.Status != qqQRStatusPending {
					return ErrQQStateInvalid
				}
				result.QRSessionID = qrSession.ID
			case errors.Is(err, gorm.ErrRecordNotFound):
				// 普通 QQ 跳转登录没有扫码会话。
			default:
				return err
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return result, nil
}

func (s *QQOAuthService) authorizeQRSession(
	ctx context.Context,
	sessionID string,
	userID int64,
) error {
	now := s.now().Unix()
	res := s.db.WithContext(ctx).Model(&QQQRSession{}).
		Where("id = ? AND status = ?", sessionID, qqQRStatusPending).
		Updates(map[string]interface{}{
			"status":        qqQRStatusAuthorized,
			"user_id":       userID,
			"error_code":    "",
			"authorized_at": now,
			"expires_at":    now + int64(qqQRAuthorizedTTL/time.Second),
		})
	if res.Error != nil {
		return res.Error
	}
	if res.RowsAffected == 0 {
		return ErrQQStateInvalid
	}
	return nil
}

func (s *QQOAuthService) failQRSession(
	ctx context.Context,
	sessionID string,
	errorCode string,
) {
	if strings.TrimSpace(sessionID) == "" {
		return
	}
	if strings.TrimSpace(errorCode) == "" {
		errorCode = "server"
	}
	if err := s.db.WithContext(ctx).Model(&QQQRSession{}).
		Where("id = ? AND status = ?", sessionID, qqQRStatusPending).
		Updates(map[string]interface{}{
			"status":     qqQRStatusFailed,
			"error_code": errorCode,
		}).Error; err != nil {
		slog.Warn("更新 QQ 扫码登录失败状态失败", "session_id", sessionID, "err", err)
	}
}

func (s *QQOAuthService) CancelAuthorization(
	ctx context.Context,
	rawState string,
	errorCode string,
) (mode string, isQR bool, err error) {
	rawState = strings.TrimSpace(rawState)
	if len(rawState) < 16 {
		return "", false, nil
	}
	if strings.TrimSpace(errorCode) == "" {
		errorCode = "cancelled"
	}
	stateHash := tokenHash(rawState)
	now := s.now().Unix()
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var state OAuthState
		err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("state_hash = ? AND provider = ?", stateHash, QQProvider).
			First(&state).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil
		}
		if err != nil {
			return err
		}
		mode = strings.TrimSpace(state.Mode)
		if mode == "" {
			mode = qqStateModeLogin
		}
		if state.ConsumedAt == 0 {
			if err := tx.Model(&OAuthState{}).
				Where("id = ? AND consumed_at = 0", state.ID).
				Update("consumed_at", now).Error; err != nil {
				return err
			}
		}
		if mode == qqStateModeBind {
			return nil
		}
		var session QQQRSession
		err = tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("state_hash = ?", stateHash).
			First(&session).Error
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil
		}
		if err != nil {
			return err
		}
		isQR = true
		if session.Status == qqQRStatusPending {
			return tx.Model(&QQQRSession{}).
				Where("id = ? AND status = ?", session.ID, qqQRStatusPending).
				Updates(map[string]interface{}{
					"status":     qqQRStatusCancelled,
					"error_code": errorCode,
				}).Error
		}
		return nil
	})
	if err != nil {
		return "", false, err
	}
	return mode, isQR, nil
}

func (s *QQOAuthService) QRStatus(
	ctx context.Context,
	sessionID string,
	pollSecret string,
) (*QQQRStatusResponse, error) {
	sessionID = strings.TrimSpace(sessionID)
	pollSecret = strings.TrimSpace(pollSecret)
	if len(sessionID) < 16 || len(pollSecret) < 16 {
		return nil, ErrQQQRInvalid
	}
	now := s.now().Unix()
	response := &QQQRStatusResponse{}
	var tokenData *TokenData
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var session QQQRSession
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where(
				"id = ? AND poll_secret_hash = ?",
				sessionID,
				tokenHash(pollSecret),
			).
			First(&session).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrQQQRInvalid
			}
			return err
		}
		response.ExpiresAt = time.Unix(session.ExpiresAt, 0)

		expire := func() error {
			if err := tx.Model(&QQQRSession{}).
				Where("id = ?", session.ID).
				Updates(map[string]interface{}{
					"status":     qqQRStatusExpired,
					"error_code": qqQRStatusExpired,
				}).Error; err != nil {
				return err
			}
			response.Status = qqQRStatusExpired
			response.ErrorCode = qqQRStatusExpired
			response.Message = qqQRStatusMessage(qqQRStatusExpired)
			return nil
		}
		fail := func(errorCode string) error {
			if err := tx.Model(&QQQRSession{}).
				Where("id = ? AND status = ?", session.ID, qqQRStatusAuthorized).
				Updates(map[string]interface{}{
					"status":     qqQRStatusFailed,
					"error_code": errorCode,
				}).Error; err != nil {
				return err
			}
			response.Status = qqQRStatusFailed
			response.ErrorCode = errorCode
			response.Message = qqQRStatusMessage(errorCode)
			return nil
		}

		switch session.Status {
		case qqQRStatusPending:
			if now > session.ExpiresAt {
				return expire()
			}
			response.Status = qqQRStatusPending
			return nil

		case qqQRStatusAuthorized:
			if now > session.ExpiresAt {
				return expire()
			}
			var user struct {
				Username string `gorm:"column:username"`
				Status   int8   `gorm:"column:status"`
			}
			if err := tx.Table("sys_users").
				Select("username, status").
				Where("id = ?", session.UserID).
				Take(&user).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					return fail("disabled")
				}
				return err
			}
			if user.Status != 1 {
				return fail("disabled")
			}
			if s.manager == nil {
				return ErrNotReady
			}
			pair, err := s.manager.Issue(int(session.UserID))
			if err != nil {
				return tokenIssue(err)
			}
			res := tx.Model(&QQQRSession{}).
				Where("id = ? AND status = ?", session.ID, qqQRStatusAuthorized).
				Updates(map[string]interface{}{
					"status":      qqQRStatusConsumed,
					"consumed_at": now,
				})
			if res.Error != nil {
				return res.Error
			}
			if res.RowsAffected == 0 {
				return ErrQQQRInvalid
			}
			tokenData = newTokenData(pair, int(session.UserID), user.Username)
			response.Status = qqQRStatusConfirmed
			response.RedirectPath = sanitizeQQRedirectPath(session.RedirectPath)
			return nil

		case qqQRStatusConfirmed, qqQRStatusConsumed:
			response.Status = qqQRStatusConsumed
			return nil

		case qqQRStatusCancelled, qqQRStatusFailed, qqQRStatusExpired:
			response.Status = session.Status
			response.ErrorCode = session.ErrorCode
			if response.ErrorCode == "" {
				response.ErrorCode = session.Status
			}
			response.Message = qqQRStatusMessage(response.ErrorCode)
			return nil

		default:
			response.Status = qqQRStatusFailed
			response.ErrorCode = "server"
			response.Message = qqQRStatusMessage("server")
			return nil
		}
	})
	if err != nil {
		return nil, err
	}
	response.Token = tokenData
	return response, nil
}

func qqCallbackErrorCode(err error) string {
	switch {
	case errors.Is(err, ErrQQStateInvalid):
		return "state"
	case errors.Is(err, ErrQQAccountDisabled):
		return "disabled"
	case errors.Is(err, ErrQQAlreadyBound):
		return "bound_other"
	case errors.Is(err, ErrQQHasOtherBinding):
		return "has_other"
	case errors.Is(err, ErrQQNotConfigured):
		return "config"
	case err != nil && strings.Contains(strings.ToUpper(err.Error()), "QQ"):
		return "qq"
	default:
		return "server"
	}
}

func qqQRStatusMessage(errorCode string) string {
	switch errorCode {
	case "cancelled":
		return "已取消 QQ 授权，请刷新二维码重试"
	case "disabled":
		return "该 QQ 绑定的账号已停用，请联系管理员"
	case "config":
		return "QQ 登录尚未配置或未启用，请联系管理员"
	case "state", "expired":
		return "二维码已过期，请刷新后重试"
	case "qq":
		return "QQ 授权失败，请刷新二维码重试"
	default:
		return "QQ 登录失败，请刷新二维码重试"
	}
}

func (s *QQOAuthService) createTicket(
	ctx context.Context,
	userID int64,
	redirectPath string,
) (string, error) {
	rawTicket, err := randomHex(32)
	if err != nil {
		return "", err
	}
	now := s.now().Unix()
	record := &OAuthTicket{
		TicketHash:   tokenHash(rawTicket),
		Provider:     QQProvider,
		UserID:       userID,
		RedirectPath: sanitizeQQRedirectPath(redirectPath),
		ExpiresAt:    now + 120,
		CreatedAt:    now,
	}
	if err := s.db.WithContext(ctx).Create(record).Error; err != nil {
		return "", fmt.Errorf("保存 QQ 登录凭证失败: %w", err)
	}
	return rawTicket, nil
}

func (s *QQOAuthService) bindQQUser(
	ctx context.Context,
	userID int64,
	openID string,
	profile *QQUserProfile,
) error {
	if userID <= 0 {
		return ErrQQStateInvalid
	}
	nickname := ""
	avatar := ""
	if profile != nil {
		nickname = clipRunes(strings.TrimSpace(profile.Nickname), 128)
		avatar = clipRunes(strings.TrimSpace(profile.AvatarURL), 512)
	}
	nowStr := s.now().Format(qqTimeLayout)
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var user struct {
			Username string `gorm:"column:username"`
			Status   int8   `gorm:"column:status"`
		}
		if err := tx.Table("sys_users").
			Select("username, status").
			Where("id = ?", userID).
			Take(&user).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				return ErrQQAccountDisabled
			}
			return err
		}
		if user.Status != 1 {
			return ErrQQAccountDisabled
		}

		var byOpenID OAuthBinding
		err := tx.Where("provider = ? AND openid = ?", QQProvider, openID).
			First(&byOpenID).Error
		if err == nil {
			if byOpenID.UserID != userID {
				return ErrQQAlreadyBound
			}
			updates := map[string]interface{}{"updated_at": nowStr}
			if nickname != "" {
				updates["nickname"] = nickname
			}
			if avatar != "" {
				updates["avatar_url"] = avatar
			}
			return tx.Model(&OAuthBinding{}).Where("id = ?", byOpenID.ID).Updates(updates).Error
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}

		var ownBinding OAuthBinding
		err = tx.Where("provider = ? AND user_id = ?", QQProvider, userID).
			First(&ownBinding).Error
		if err == nil {
			return ErrQQHasOtherBinding
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}

		return tx.Create(&OAuthBinding{
			Provider:  QQProvider,
			OpenID:    openID,
			UserID:    userID,
			Nickname:  nickname,
			AvatarURL: avatar,
			CreatedAt: nowStr,
			UpdatedAt: nowStr,
		}).Error
	})
}

func (s *QQOAuthService) findOrCreateQQUser(
	ctx context.Context,
	openID string,
	profile *QQUserProfile,
) (int64, string, error) {
	nickname := ""
	avatar := ""
	var gender int8
	if profile != nil {
		nickname = clipRunes(strings.TrimSpace(profile.Nickname), 50)
		avatar = clipRunes(strings.TrimSpace(profile.AvatarURL), 255)
		gender = profile.GenderCode()
	}
	displayNickname := nickname
	if displayNickname == "" {
		displayNickname = "QQ用户"
	}
	nowValue := s.now()
	nowStr := nowValue.Format(qqTimeLayout)

	var existing OAuthBinding
	err := s.db.WithContext(ctx).
		Where("provider = ? AND openid = ?", QQProvider, openID).
		First(&existing).Error
	if err == nil {
		return s.loginExistingQQUser(ctx, &existing, nickname, avatar, gender, nowStr)
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return 0, "", err
	}

	membershipSettings, err := s.membership.Settings(ctx)
	if err != nil {
		return 0, "", fmt.Errorf("读取注册会员配置失败: %w", err)
	}
	var (
		userID   int64
		username string
	)
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var binding OAuthBinding
		bindErr := tx.Where("provider = ? AND openid = ?", QQProvider, openID).
			First(&binding).Error
		if bindErr == nil {
			userID = binding.UserID
			if err := tx.Table("sys_users").
				Where("id = ? AND status = 1", userID).
				Pluck("username", &username).Error; err != nil {
				return err
			}
			if username == "" {
				return ErrQQAccountDisabled
			}
			return nil
		}
		if !errors.Is(bindErr, gorm.ErrRecordNotFound) {
			return bindErr
		}

		username = qqUsername(openID)
		randomPassword, err := randomHex(32)
		if err != nil {
			return err
		}
		if s.authenticator == nil {
			return ErrNotReady
		}
		passwordHash, err := s.authenticator.HashPassword(randomPassword)
		if err != nil {
			return err
		}
		if err := tx.Table("sys_users").Create(map[string]interface{}{
			"username": username,
			"password": passwordHash,
			"status":   1,
		}).Error; err != nil {
			return err
		}
		if err := tx.Table("sys_users").
			Where("username = ?", username).
			Pluck("id", &userID).Error; err != nil {
			return err
		}
		if err := ensureUserRole(tx, userID); err != nil {
			return err
		}
		if err := tx.Table("sys_users_info").Create(map[string]interface{}{
			"user_id":    userID,
			"nickname":   displayNickname,
			"avatar":     avatar,
			"gender":     gender,
			"birthday":   "",
			"signature":  "",
			"created_at": nowStr,
			"updated_at": nowStr,
		}).Error; err != nil {
			return err
		}
		if err := tx.Create(&OAuthBinding{
			Provider:  QQProvider,
			OpenID:    openID,
			UserID:    userID,
			Nickname:  displayNickname,
			AvatarURL: avatar,
			CreatedAt: nowStr,
			UpdatedAt: nowStr,
		}).Error; err != nil {
			return err
		}
		if membershipSettings.RegisterVipDays > 0 {
			gift := buildRegistrationVip(userID, membershipSettings.RegisterVipDays, nowValue)
			if gift != nil {
				if err := tx.Create(gift).Error; err != nil {
					return err
				}
			}
		}
		return nil
	})
	if err != nil {
		return 0, "", err
	}
	return userID, username, nil
}

func (s *QQOAuthService) loginExistingQQUser(
	ctx context.Context,
	binding *OAuthBinding,
	nickname string,
	avatar string,
	gender int8,
	nowStr string,
) (int64, string, error) {
	var user struct {
		Username string `gorm:"column:username"`
		Status   int8   `gorm:"column:status"`
	}
	if err := s.db.WithContext(ctx).Table("sys_users").
		Select("username, status").
		Where("id = ?", binding.UserID).
		Take(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return 0, "", ErrQQAccountDisabled
		}
		return 0, "", err
	}
	if user.Status != 1 {
		return 0, "", ErrQQAccountDisabled
	}
	updates := map[string]interface{}{"updated_at": nowStr}
	if nickname != "" {
		updates["nickname"] = nickname
	}
	if avatar != "" {
		updates["avatar_url"] = avatar
	}
	_ = s.db.WithContext(ctx).Model(&OAuthBinding{}).
		Where("id = ?", binding.ID).
		Updates(updates).Error
	// 保留用户在站内自行维护的昵称与头像；仅在缺少扩展资料时补建一条。
	var infoCount int64
	if err := s.db.WithContext(ctx).Table("sys_users_info").
		Where("user_id = ?", binding.UserID).
		Count(&infoCount).Error; err == nil && infoCount == 0 {
		_ = s.db.WithContext(ctx).Table("sys_users_info").Create(map[string]interface{}{
			"user_id":    binding.UserID,
			"nickname":   nickname,
			"avatar":     avatar,
			"gender":     gender,
			"birthday":   "",
			"signature":  "",
			"created_at": nowStr,
			"updated_at": nowStr,
		}).Error
	}
	return binding.UserID, user.Username, nil
}

func qqUsername(openID string) string {
	sum := sha256.Sum256([]byte("qq:" + openID))
	return "qq_" + hex.EncodeToString(sum[:16])
}

func isQQAutoCreatedUsername(username string) bool {
	return strings.HasPrefix(strings.ToLower(strings.TrimSpace(username)), "qq_")
}

func sanitizeQQRedirectPath(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" || len(raw) > 512 {
		return "/"
	}
	if !strings.HasPrefix(raw, "/") ||
		strings.HasPrefix(raw, "//") ||
		strings.Contains(raw, "\\") ||
		strings.ContainsAny(raw, "\r\n") ||
		strings.HasPrefix(raw, "/auth/") {
		return "/"
	}
	return raw
}

func qqFrontendBase(runtime *QQRuntimeSettings) string {
	if runtime == nil {
		return ""
	}
	if base := strings.TrimSpace(runtime.FrontendBaseURL); base != "" {
		return strings.TrimRight(base, "/")
	}
	u, err := url.Parse(strings.TrimSpace(runtime.RedirectURI))
	if err != nil || u.Scheme == "" || u.Host == "" {
		return ""
	}
	return u.Scheme + "://" + u.Host
}

func clipRunes(value string, max int) string {
	runes := []rune(value)
	if len(runes) <= max {
		return value
	}
	return string(runes[:max])
}
