package mailcenter

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/mail"
	"strings"
	"time"

	"gorm.io/gorm"

	"FishDreamGo/internal/platform/config"
)

const (
	settingsRowID       = 1
	timeLayout          = "2006-01-02 15:04:05"
	maxBroadcastSubject = 120
	maxBroadcastContent = 5000
	maxBroadcastTargets = 1000
	broadcastInterval   = 120 * time.Millisecond
)

var (
	ErrNotConfigured = errors.New("邮件服务尚未配置或已停用，请先完成 SMTP 设置")
	ErrInvalidInput  = errors.New("邮件参数不合法")
)

type Service struct {
	db       *gorm.DB
	defaults config.SMTPConfig
	secret   []byte
}

func NewService(db *gorm.DB, defaults config.SMTPConfig, secret string) *Service {
	return &Service{db: db, defaults: defaults, secret: []byte(secret)}
}

func (s *Service) View(ctx context.Context) (*SettingsView, error) {
	runtime, err := s.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	passwordSource := runtime.PasswordFrom
	if passwordSource == "" {
		passwordSource = "none"
	}
	source := runtime.Source
	if source == "" {
		source = "none"
	}
	return &SettingsView{
		Enabled:            runtime.Enabled,
		Configured:         runtime.Configured(),
		Host:               runtime.Host,
		Port:               runtime.Port,
		Security:           runtime.Security,
		Username:           runtime.Username,
		PasswordConfigured: runtime.Password != "",
		PasswordSource:     passwordSource,
		From:               runtime.From,
		FromName:           runtime.FromName,
		Source:             source,
		UpdatedAt:          runtime.UpdatedAt,
		UpdatedBy:          runtime.UpdatedBy,
	}, nil
}

func (s *Service) Runtime(ctx context.Context) (RuntimeSettings, error) {
	env := envRuntime(s.defaults)
	if s.db == nil {
		return env, nil
	}
	var row Settings
	if err := s.db.WithContext(ctx).Where("id = ?", settingsRowID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return env, nil
		}
		return env, err
	}
	hasDBConfig := strings.TrimSpace(row.Host) != "" ||
		strings.TrimSpace(row.From) != "" ||
		strings.TrimSpace(row.Username) != "" ||
		strings.TrimSpace(row.PasswordCipher) != ""
	if !hasDBConfig {
		return env, nil
	}
	runtime := RuntimeSettings{
		Enabled:      row.Enabled,
		Host:         strings.TrimSpace(row.Host),
		Port:         row.Port,
		Security:     normalizeSecurity(row.Security, row.Port),
		Username:     strings.TrimSpace(row.Username),
		From:         strings.TrimSpace(row.From),
		FromName:     strings.TrimSpace(row.FromName),
		Source:       "admin",
		PasswordFrom: "none",
		UpdatedAt:    row.UpdatedAt,
		UpdatedBy:    row.UpdatedBy,
	}
	if row.PasswordCipher != "" {
		password, err := s.decrypt(row.PasswordCipher)
		if err != nil {
			return runtime, fmt.Errorf("读取 SMTP 密码失败: %w", err)
		}
		runtime.Password = password
		runtime.PasswordFrom = "admin"
	} else if env.Password != "" {
		runtime.Password = env.Password
		runtime.PasswordFrom = env.PasswordFrom
	}
	return runtime, nil
}

func (s *Service) Save(ctx context.Context, req UpdateSettingsRequest, updatedBy string) (*SettingsView, error) {
	host := strings.TrimSpace(req.Host)
	if strings.Contains(host, "://") || strings.ContainsAny(host, "/ \t\r\n") {
		return nil, fmt.Errorf("%w: SMTP 服务器只填写主机名，例如 smtp.qq.com", ErrInvalidInput)
	}
	port := req.Port
	if port == 0 {
		port = 587
	}
	if port < 1 || port > 65535 {
		return nil, fmt.Errorf("%w: SMTP 端口必须在 1-65535 之间", ErrInvalidInput)
	}
	security := normalizeSecurity(req.Security, port)
	username := strings.TrimSpace(req.Username)
	from := strings.TrimSpace(req.From)
	fromName := strings.TrimSpace(req.FromName)
	if len([]rune(fromName)) > 80 {
		return nil, fmt.Errorf("%w: 发件人名称不能超过 80 个字符", ErrInvalidInput)
	}
	if req.Enabled {
		if host == "" {
			return nil, fmt.Errorf("%w: 启用邮件服务时必须填写 SMTP 服务器", ErrInvalidInput)
		}
		parsedFrom, err := mail.ParseAddress(from)
		if err != nil {
			return nil, fmt.Errorf("%w: 发件邮箱格式不正确", ErrInvalidInput)
		}
		from = parsedFrom.Address
	}
	var row Settings
	found := true
	if err := s.db.WithContext(ctx).Where("id = ?", settingsRowID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			found = false
			row.ID = settingsRowID
		} else {
			return nil, err
		}
	}
	if req.ClearPassword {
		row.PasswordCipher = ""
	} else if password := strings.TrimSpace(req.Password); password != "" {
		encrypted, err := s.encrypt(password)
		if err != nil {
			return nil, fmt.Errorf("SMTP 密码加密失败: %w", err)
		}
		row.PasswordCipher = encrypted
	}
	if req.Enabled && username != "" && row.PasswordCipher == "" {
		env := envRuntime(s.defaults)
		if env.Password == "" {
			return nil, fmt.Errorf("%w: 填写 SMTP 用户名后必须同时填写密码或授权码", ErrInvalidInput)
		}
	}
	row.Enabled = req.Enabled
	row.Host = host
	row.Port = port
	row.Security = security
	row.Username = username
	row.From = from
	row.FromName = fromName
	row.UpdatedAt = time.Now().Format(timeLayout)
	row.UpdatedBy = updatedBy
	if found {
		if err := s.db.WithContext(ctx).Save(&row).Error; err != nil {
			return nil, err
		}
	} else if err := s.db.WithContext(ctx).Create(&row).Error; err != nil {
		return nil, err
	}
	return s.View(ctx)
}

func (s *Service) Enabled(ctx context.Context) bool {
	runtime, err := s.Runtime(ctx)
	return err == nil && runtime.Configured()
}

func (s *Service) SendVerificationCode(ctx context.Context, to, code, purpose string) error {
	runtime, err := s.Runtime(ctx)
	if err != nil {
		return err
	}
	if !runtime.Configured() {
		return ErrNotConfigured
	}
	action := "完成操作"
	switch purpose {
	case "register":
		action = "注册账户"
	case "reset-password":
		action = "重置密码"
	}
	subject := "鱼梦工具验证码"
	body := fmt.Sprintf(
		"您正在%s，验证码为：%s\n\n验证码 10 分钟内有效，请勿转发给他人。如非本人操作，请忽略本邮件。\n",
		action, code,
	)
	return sendSMTP(ctx, runtime, to, subject, body)
}

func (s *Service) SendTest(ctx context.Context, to string) (*TestResult, error) {
	runtime, err := s.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	if !runtime.Configured() {
		return nil, ErrNotConfigured
	}
	recipient, err := mail.ParseAddress(strings.TrimSpace(to))
	if err != nil {
		return nil, fmt.Errorf("%w: 测试收件邮箱格式不正确", ErrInvalidInput)
	}
	started := time.Now()
	subject := "鱼梦工具 SMTP 配置测试"
	body := fmt.Sprintf(
		"这是一封来自鱼梦工具后台的 SMTP 测试邮件。\n\nSMTP 服务器：%s:%d\n加密方式：%s\n发件邮箱：%s\n发送时间：%s\n\n收到此邮件说明 SMTP 配置可用，注册验证码与群发通知功能可以正常使用。",
		runtime.Host, runtime.Port, securityLabel(runtime.Security), runtime.From,
		time.Now().Format(timeLayout),
	)
	if err := sendSMTP(ctx, runtime, recipient.Address, subject, body); err != nil {
		return nil, err
	}
	return &TestResult{
		To:        recipient.Address,
		LatencyMs: time.Since(started).Milliseconds(),
		Host:      runtime.Host,
		From:      runtime.From,
	}, nil
}

func (s *Service) AudienceCounts(ctx context.Context) (*AudienceCounts, error) {
	all, err := s.audienceRecipients(ctx, "all")
	if err != nil {
		return nil, err
	}
	normal, err := s.audienceRecipients(ctx, "normal")
	if err != nil {
		return nil, err
	}
	vip, err := s.audienceRecipients(ctx, "vip")
	if err != nil {
		return nil, err
	}
	return &AudienceCounts{All: len(all), Normal: len(normal), VIP: len(vip)}, nil
}

func (s *Service) Broadcast(ctx context.Context, req BroadcastRequest, operator string) (*BroadcastResult, error) {
	runtime, err := s.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	if !runtime.Configured() {
		return nil, ErrNotConfigured
	}
	audience := strings.ToLower(strings.TrimSpace(req.Audience))
	if audience != "all" && audience != "normal" && audience != "vip" {
		return nil, fmt.Errorf("%w: 请选择有效的收件人范围", ErrInvalidInput)
	}
	subject := strings.TrimSpace(req.Subject)
	content := strings.TrimSpace(req.Content)
	if subject == "" || len([]rune(subject)) > maxBroadcastSubject {
		return nil, fmt.Errorf("%w: 邮件标题不能为空且不能超过 %d 个字符", ErrInvalidInput, maxBroadcastSubject)
	}
	if content == "" || len([]rune(content)) > maxBroadcastContent {
		return nil, fmt.Errorf("%w: 通知正文不能为空且不能超过 %d 个字符", ErrInvalidInput, maxBroadcastContent)
	}
	recipients, err := s.audienceRecipients(ctx, audience)
	if err != nil {
		return nil, err
	}
	if len(recipients) > maxBroadcastTargets {
		return nil, fmt.Errorf("%w: 单次群发最多支持 %d 位收件人，请缩小发送范围", ErrInvalidInput, maxBroadcastTargets)
	}
	result := &BroadcastResult{
		Audience: audience,
		Total:    len(recipients),
		Failures: make([]BroadcastFailure, 0),
	}
	body := content + "\n\n——\n此邮件由鱼梦工具后台发送，请勿直接回复。"
	for index, recipient := range recipients {
		if ctx.Err() != nil {
			break
		}
		sendErr := sendSMTP(ctx, runtime, recipient.Email, subject, body)
		if sendErr != nil {
			result.Failed++
			if len(result.Failures) < 30 {
				result.Failures = append(result.Failures, BroadcastFailure{
					UserID:   recipient.ID,
					Username: recipient.Username,
					Email:    recipient.Email,
					Error:    clipText(safeMailError(sendErr), 240),
				})
			}
		} else {
			result.Sent++
		}
		if index < len(recipients)-1 && broadcastInterval > 0 {
			timer := time.NewTimer(broadcastInterval)
			select {
			case <-ctx.Done():
				timer.Stop()
			case <-timer.C:
			}
		}
	}
	slog.Info("后台群发邮件完成",
		"operator", operator, "audience", audience, "total", result.Total,
		"sent", result.Sent, "failed", result.Failed,
	)
	return result, nil
}

type recipient struct {
	ID       int64  `gorm:"column:id"`
	Username string `gorm:"column:username"`
	Email    string `gorm:"column:email"`
}

func (s *Service) audienceRecipients(ctx context.Context, audience string) ([]recipient, error) {
	now := time.Now().Format(timeLayout)
	activeMember := "EXISTS (SELECT 1 FROM membership_users m WHERE m.user_id = u.id AND m.status = 'active' AND (m.expires_at IS NULL OR m.expires_at = '' OR m.expires_at >= ?))"
	superAdmin := "EXISTS (SELECT 1 FROM sys_user_role ur JOIN sys_role r ON r.role_id = ur.role_id WHERE ur.user_id = u.id AND r.role_key = 'superadmin' AND r.del_flag = '0')"
	query := s.db.WithContext(ctx).Table("sys_users AS u").
		Select("u.id, u.username, u.email").
		Where("u.status = 1 AND u.email IS NOT NULL AND TRIM(u.email) <> ''")
	switch audience {
	case "vip":
		query = query.Where(activeMember, now)
	case "normal":
		query = query.Where("NOT "+activeMember+" AND NOT "+superAdmin, now)
	}
	var rows []recipient
	if err := query.Order("u.id ASC").Scan(&rows).Error; err != nil {
		return nil, err
	}
	seen := make(map[string]struct{}, len(rows))
	result := make([]recipient, 0, len(rows))
	for _, row := range rows {
		parsed, err := mail.ParseAddress(strings.TrimSpace(row.Email))
		if err != nil {
			continue
		}
		email := strings.ToLower(parsed.Address)
		if _, exists := seen[email]; exists {
			continue
		}
		seen[email] = struct{}{}
		row.Email = email
		result = append(result, row)
	}
	return result, nil
}

func (s *Service) encrypt(plain string) (string, error) {
	key := sha256.Sum256(s.secret)
	block, err := aes.NewCipher(key[:])
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(gcm.Seal(nonce, nonce, []byte(plain), nil)), nil
}

func (s *Service) decrypt(encoded string) (string, error) {
	payload, err := base64.StdEncoding.DecodeString(encoded)
	if err != nil {
		return "", err
	}
	key := sha256.Sum256(s.secret)
	block, err := aes.NewCipher(key[:])
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(payload) < gcm.NonceSize() {
		return "", errors.New("encrypted SMTP password is truncated")
	}
	nonce, ciphertext := payload[:gcm.NonceSize()], payload[gcm.NonceSize():]
	plain, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}

func envRuntime(cfg config.SMTPConfig) RuntimeSettings {
	port := cfg.Port
	if port == 0 {
		port = 587
	}
	passwordFrom := "none"
	if cfg.Password != "" {
		passwordFrom = "environment"
	}
	source := "none"
	if cfg.Host != "" || cfg.From != "" {
		source = "environment"
	}
	return RuntimeSettings{
		Enabled:      cfg.Enabled(),
		Host:         strings.TrimSpace(cfg.Host),
		Port:         port,
		Security:     securityForPort(port),
		Username:     strings.TrimSpace(cfg.Username),
		Password:     cfg.Password,
		From:         strings.TrimSpace(cfg.From),
		Source:       source,
		PasswordFrom: passwordFrom,
	}
}

func normalizeSecurity(value string, port int) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case SecuritySSL, SecuritySTARTTLS, SecurityNone:
		return strings.ToLower(strings.TrimSpace(value))
	default:
		return securityForPort(port)
	}
}

func securityForPort(port int) string {
	if port == 465 {
		return SecuritySSL
	}
	return SecuritySTARTTLS
}

func securityLabel(value string) string {
	switch value {
	case SecuritySSL:
		return "SSL/TLS"
	case SecurityNone:
		return "无加密"
	default:
		return "STARTTLS"
	}
}

func safeMailError(err error) string {
	if err == nil {
		return ""
	}
	text := strings.TrimSpace(err.Error())
	if text == "" {
		return "发送失败"
	}
	return text
}

func clipText(value string, limit int) string {
	runes := []rune(value)
	if len(runes) <= limit {
		return value
	}
	return string(runes[:limit])
}

func randomToken(bytesCount int) string {
	buf := make([]byte, bytesCount)
	if _, err := rand.Read(buf); err != nil {
		return fmt.Sprintf("%x", time.Now().UnixNano())
	}
	return hex.EncodeToString(buf)
}
