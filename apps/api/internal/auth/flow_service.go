package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"math/big"
	"net/mail"
	"regexp"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"FishDreamGo/internal/mailcenter"
	"FishDreamGo/internal/membership"
	platformauth "FishDreamGo/internal/platform/auth"
	"FishDreamGo/internal/platform/config"
)

var (
	ErrMailNotConfigured = errors.New("邮件服务尚未配置，请联系管理员")
	ErrInvalidCode       = errors.New("验证码无效或已过期")
	ErrAccountExists     = errors.New("用户名或邮箱已注册")
	ErrInvalidRegister   = errors.New("注册信息不符合要求")
	ErrQRInvalid         = errors.New("扫码登录会话无效或已过期")
)

var usernamePattern = regexp.MustCompile(`^[a-zA-Z0-9_\-]{3,50}$`)

type FlowService struct {
	db            *gorm.DB
	authenticator *platformauth.Authenticator
	manager       *platformauth.Manager
	mailer        *Mailer
	membership    *membership.Service
	flow          config.AuthFlowConfig
}

func NewFlowService(db *gorm.DB, authenticator *platformauth.Authenticator, manager *platformauth.Manager, smtp config.SMTPConfig, secret string, flow config.AuthFlowConfig) *FlowService {
	return &FlowService{
		db:            db,
		authenticator: authenticator,
		manager:       manager,
		mailer:        NewMailer(db, smtp, secret),
		membership:    membership.NewService(db),
		flow:          flow,
	}
}

func (s *FlowService) SendRegistrationCode(ctx context.Context, email string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	if _, err := mail.ParseAddress(email); err != nil {
		return errors.New("请输入有效邮箱地址")
	}
	var count int64
	if err := s.db.WithContext(ctx).Table("sys_users").Where("LOWER(email) = ?", email).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return ErrAccountExists
	}
	return s.sendCode(ctx, "register", email)
}

func (s *FlowService) SendPasswordResetCode(ctx context.Context, account string) error {
	user, err := s.findByAccount(ctx, account)
	if err != nil {
		return err
	}
	if strings.TrimSpace(user.Email) == "" {
		return errors.New("该账户未绑定邮箱，请联系管理员重置密码")
	}
	return s.sendCode(ctx, "reset-password", strings.ToLower(strings.TrimSpace(user.Email)))
}

func (s *FlowService) sendCode(ctx context.Context, purpose, target string) error {
	if !s.mailer.Enabled(ctx) {
		return ErrMailNotConfigured
	}
	var recent int64
	if err := s.db.WithContext(ctx).Model(&VerificationCode{}).
		Where("target = ? AND purpose = ? AND created_at > ?", target, purpose, time.Now().Add(-time.Minute).Unix()).
		Count(&recent).Error; err != nil {
		return err
	}
	if recent > 0 {
		return errors.New("验证码发送过于频繁，请稍后再试")
	}
	code, err := numericCode()
	if err != nil {
		return err
	}
	record := &VerificationCode{
		Purpose:   purpose,
		Target:    target,
		CodeHash:  tokenHash(code),
		ExpiresAt: time.Now().Add(s.flow.CodeTTL).Unix(),
		CreatedAt: time.Now().Unix(),
	}
	if err := s.db.WithContext(ctx).Create(record).Error; err != nil {
		return err
	}
	if err := s.mailer.SendVerificationCode(ctx, target, code, purpose); err != nil {
		_ = s.db.WithContext(ctx).Delete(record).Error
		if errors.Is(err, mailcenter.ErrNotConfigured) {
			return ErrMailNotConfigured
		}
		return errors.New("验证码邮件发送失败，请稍后重试")
	}
	return nil
}

func (s *FlowService) Register(ctx context.Context, req RegisterRequest) (*TokenData, error) {
	username := strings.TrimSpace(req.Username)
	email := strings.ToLower(strings.TrimSpace(req.Email))
	phone := strings.TrimSpace(req.Phone)
	if !usernamePattern.MatchString(username) {
		return nil, fmt.Errorf("%w: 用户名需为 3-50 位字母、数字、下划线或短横线", ErrInvalidRegister)
	}
	if len(req.Password) < 8 || len(req.Password) > 72 {
		return nil, fmt.Errorf("%w: 密码长度需为 8-72 字节", ErrInvalidRegister)
	}
	if _, err := mail.ParseAddress(email); err != nil {
		return nil, fmt.Errorf("%w: 邮箱格式不正确", ErrInvalidRegister)
	}
	if phone != "" && !regexp.MustCompile(`^[0-9+\-\s]{6,20}$`).MatchString(phone) {
		return nil, fmt.Errorf("%w: 手机号格式不正确", ErrInvalidRegister)
	}

	settings, err := s.membership.Settings(ctx)
	if err != nil {
		return nil, fmt.Errorf("读取注册会员配置失败: %w", err)
	}
	giftVipDays := 0
	giftVipExpiresAt := ""
	if settings.RegisterVipDays > 0 {
		giftVipDays = settings.RegisterVipDays
	}

	var userID int64
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var count int64
		if err := tx.Table("sys_users").
			Where("username = ? OR LOWER(email) = ? OR (? <> '' AND phone = ?)", username, email, phone, phone).
			Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			return ErrAccountExists
		}
		if s.flow.RequireEmailCode {
			if err := consumeCode(tx, "register", email, req.EmailCode); err != nil {
				return err
			}
		}
		hash, err := s.authenticator.HashPassword(req.Password)
		if err != nil {
			return err
		}
		row := map[string]interface{}{
			"username": username,
			"password": hash,
			"email":    email,
			"phone":    phone,
			"status":   1,
		}
		if err := tx.Table("sys_users").Create(row).Error; err != nil {
			return err
		}
		if err := tx.Table("sys_users").Where("username = ?", username).Pluck("id", &userID).Error; err != nil {
			return err
		}
		if err := ensureUserRole(tx, userID); err != nil {
			return err
		}
		if giftVipDays > 0 {
			gift := buildRegistrationVip(userID, giftVipDays, time.Now())
			if gift == nil {
				return errors.New("生成注册会员权益失败")
			}
			if err := tx.Create(gift).Error; err != nil {
				return err
			}
			giftVipExpiresAt = gift.ExpiresAt
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	pair, err := s.manager.Issue(int(userID))
	if err != nil {
		return nil, ErrTokenIssue
	}
	data := newTokenData(pair, int(userID), username)
	data.GiftVipDays = giftVipDays
	data.GiftVipExpiresAt = giftVipExpiresAt
	return data, nil
}

func buildRegistrationVip(
	userID int64,
	days int,
	at time.Time,
) *membership.Membership {
	if userID <= 0 || days <= 0 {
		return nil
	}
	const layout = "2006-01-02 15:04:05"
	stamp := at.Format(layout)
	return &membership.Membership{
		UserID:    userID,
		PlanName:  "注册体验会员",
		Status:    membership.StatusActive,
		ExpiresAt: at.AddDate(0, 0, days).Format(layout),
		GrantedBy: "system",
		Notes:     fmt.Sprintf("注册自动赠送 %d 天 VIP", days),
		CreatedAt: stamp,
		UpdatedAt: stamp,
	}
}

func (s *FlowService) ResetPassword(ctx context.Context, req ResetPasswordRequest) error {
	if len(req.NewPassword) < 8 || len(req.NewPassword) > 72 {
		return errors.New("新密码长度需为 8-72 字节")
	}
	user, err := s.findByAccount(ctx, req.Account)
	if err != nil {
		return err
	}
	if strings.TrimSpace(user.Email) == "" {
		return errors.New("该账户未绑定邮箱")
	}
	hash, err := s.authenticator.HashPassword(req.NewPassword)
	if err != nil {
		return err
	}
	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := consumeCode(tx, "reset-password", strings.ToLower(user.Email), req.EmailCode); err != nil {
			return err
		}
		return tx.Table("sys_users").Where("id = ?", user.ID).Update("password", hash).Error
	})
	if err != nil {
		return err
	}
	s.manager.Revoke(int(user.ID))
	return nil
}

func (s *FlowService) CreateQRSession(ctx context.Context) (*QRCreateResponse, error) {
	id, err := randomHex(24)
	if err != nil {
		return nil, err
	}
	pollSecret, err := randomHex(32)
	if err != nil {
		return nil, err
	}
	expiresAt := time.Now().Add(s.flow.QRSessionTTL)
	session := &QRSession{
		ID:             id,
		PollSecretHash: tokenHash(pollSecret),
		Status:         "pending",
		ExpiresAt:      expiresAt.Unix(),
		CreatedAt:      time.Now().Unix(),
	}
	if err := s.db.WithContext(ctx).Create(session).Error; err != nil {
		return nil, err
	}
	return &QRCreateResponse{
		SessionID:  id,
		PollSecret: pollSecret,
		ExpiresAt:  expiresAt,
		DeepLink:   "multi-ai://login/scan?session=" + id,
	}, nil
}

func (s *FlowService) QRStatus(ctx context.Context, sessionID, pollSecret string) (*QRStatusResponse, error) {
	response := &QRStatusResponse{Status: "pending"}
	var tokenData *TokenData
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var session QRSession
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Where("id = ?", sessionID).First(&session).Error; err != nil {
			slog.Warn("扫码登录会话读取失败", "session_id", sessionID, "err", err)
			return ErrQRInvalid
		}
		if session.PollSecretHash != tokenHash(pollSecret) {
			slog.Warn("扫码登录轮询密钥不匹配", "session_id", sessionID)
			return ErrQRInvalid
		}
		response.ExpiresAt = time.Unix(session.ExpiresAt, 0)
		if time.Now().Unix() > session.ExpiresAt && session.Status != "consumed" {
			session.Status = "expired"
			_ = tx.Save(&session).Error
		}
		response.Status = session.Status
		if session.Status != "confirmed" {
			return nil
		}
		pair, err := s.manager.Issue(session.UserID)
		if err != nil {
			return ErrTokenIssue
		}
		now := time.Now().Unix()
		session.Status = "consumed"
		session.ConsumedAt = now
		if err := tx.Save(&session).Error; err != nil {
			return err
		}
		tokenData = newTokenData(pair, session.UserID, "")
		return nil
	})
	if err != nil {
		return nil, err
	}
	response.Token = tokenData
	return response, nil
}

func (s *FlowService) ScanQR(ctx context.Context, userID int, sessionID string) error {
	var session QRSession
	if err := s.db.WithContext(ctx).Where("id = ?", sessionID).First(&session).Error; err != nil {
		return ErrQRInvalid
	}
	if time.Now().Unix() > session.ExpiresAt || (session.Status != "pending" && session.Status != "scanned") {
		return ErrQRInvalid
	}
	now := time.Now().Unix()
	return s.db.WithContext(ctx).Model(&QRSession{}).Where("id = ?", sessionID).Updates(map[string]any{
		"status":        "scanned",
		"scanned_by_id": userID,
		"scanned_at":    now,
	}).Error
}

func (s *FlowService) ConfirmQR(ctx context.Context, userID int, sessionID string, cancel bool) error {
	var session QRSession
	if err := s.db.WithContext(ctx).Where("id = ?", sessionID).First(&session).Error; err != nil {
		return ErrQRInvalid
	}
	if time.Now().Unix() > session.ExpiresAt || (session.Status != "pending" && session.Status != "scanned") {
		return ErrQRInvalid
	}
	if session.ScannedByID != 0 && session.ScannedByID != userID {
		return errors.New("该二维码已被其他账户扫描")
	}
	status := "confirmed"
	if cancel {
		status = "cancelled"
	}
	now := time.Now().Unix()
	updates := map[string]any{
		"status":        status,
		"user_id":       userID,
		"scanned_by_id": userID,
		"confirmed_at":  now,
	}
	return s.db.WithContext(ctx).Model(&QRSession{}).Where("id = ?", sessionID).Updates(updates).Error
}

func (s *FlowService) findByAccount(ctx context.Context, account string) (*struct {
	ID       int64
	Username string
	Email    string
}, error) {
	account = strings.TrimSpace(account)
	if account == "" {
		return nil, errors.New("请输入用户名或邮箱")
	}
	var user struct {
		ID       int64
		Username string
		Email    string
	}
	if err := s.db.WithContext(ctx).Table("sys_users").
		Select("id, username, email").
		Where("username = ? OR LOWER(email) = ?", account, strings.ToLower(account)).
		Limit(1).Take(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("账户不存在")
		}
		return nil, err
	}
	return &user, nil
}

func consumeCode(tx *gorm.DB, purpose, target, code string) error {
	code = strings.TrimSpace(code)
	if code == "" {
		return ErrInvalidCode
	}
	var record VerificationCode
	now := time.Now().Unix()
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
		Where("purpose = ? AND target = ? AND code_hash = ? AND (consumed_at IS NULL OR consumed_at = 0) AND expires_at > ?",
			purpose, target, tokenHash(code), now).
		Order("id DESC").First(&record).Error; err != nil {
		return ErrInvalidCode
	}
	result := tx.Model(&VerificationCode{}).
		Where("id = ? AND (consumed_at IS NULL OR consumed_at = 0)", record.ID).
		Update("consumed_at", now)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected != 1 {
		return ErrInvalidCode
	}
	return nil
}

func ensureUserRole(tx *gorm.DB, userID int64) error {
	var roleID int64
	if err := tx.Table("sys_role").
		Where("role_key = ? AND del_flag = '0'", "user").
		Pluck("role_id", &roleID).Error; err != nil {
		return err
	}
	if roleID == 0 {
		now := time.Now()
		if err := tx.Table("sys_role").Create(map[string]any{
			"role_name":   "普通用户",
			"role_key":    "user",
			"role_sort":   10,
			"data_scope":  "1",
			"status":      "0",
			"del_flag":    "0",
			"create_by":   "system",
			"create_time": now,
			"update_by":   "system",
			"update_time": now,
			"remark":      "注册用户默认角色",
		}).Error; err != nil {
			return err
		}
		if err := tx.Table("sys_role").Where("role_key = ?", "user").Pluck("role_id", &roleID).Error; err != nil {
			return err
		}
	}
	var menuIDs []int64
	if err := tx.Table("sys_menu").
		Where("component IN ?", []string{"ContractManagement", "ContractReview", "PptGenerator", "OCRStudio", "AIHistory", "FileManage"}).
		Pluck("id", &menuIDs).Error; err != nil {
		return err
	}
	for _, menuID := range menuIDs {
		if err := tx.Exec(
			"INSERT IGNORE INTO sys_role_menu (role_id, menu_id) VALUES (?, ?)",
			roleID, menuID,
		).Error; err != nil {
			return err
		}
	}
	return tx.Exec(
		"INSERT IGNORE INTO sys_user_role (user_id, role_id) VALUES (?, ?)",
		userID, roleID,
	).Error
}

func numericCode() (string, error) {
	value, err := rand.Int(rand.Reader, big.NewInt(1000000))
	if err != nil {
		return "", err
	}
	return fmt.Sprintf("%06d", value.Int64()), nil
}

func randomHex(bytesCount int) (string, error) {
	buf := make([]byte, bytesCount)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return hex.EncodeToString(buf), nil
}

func tokenHash(value string) string {
	sum := sha256.Sum256([]byte(value))
	return hex.EncodeToString(sum[:])
}
