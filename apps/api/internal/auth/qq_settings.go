package auth

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"net/url"
	"strings"
	"time"

	"gorm.io/gorm"
)

type QQSettingsView struct {
	Enabled          bool   `json:"enabled"`
	Configured       bool   `json:"configured"`
	Ready            bool   `json:"ready"`
	AppID            string `json:"appId"`
	AppKeyConfigured bool   `json:"appKeyConfigured"`
	RedirectURI      string `json:"redirectUri"`
	FrontendBaseURL  string `json:"frontendBaseUrl"`
	Scope            string `json:"scope"`
	UpdatedAt        string `json:"updatedAt"`
	UpdatedBy        string `json:"updatedBy"`
}

type QQUpdateSettingsRequest struct {
	Enabled         bool   `json:"enabled"`
	AppID           string `json:"appId"`
	AppKey          string `json:"appKey"`
	ClearAppKey     bool   `json:"clearAppKey"`
	RedirectURI     string `json:"redirectUri"`
	FrontendBaseURL string `json:"frontendBaseUrl"`
	Scope           string `json:"scope"`
}

type QQPublicAvailability struct {
	Enabled    bool `json:"enabled"`
	Configured bool `json:"configured"`
}

type QQRuntimeSettings struct {
	Enabled         bool
	AppID           string
	AppKey          string
	RedirectURI     string
	FrontendBaseURL string
	Scope           string
	UpdatedAt       string
	UpdatedBy       string
}

func (s QQRuntimeSettings) Configured() bool {
	if strings.TrimSpace(s.AppID) == "" || strings.TrimSpace(s.AppKey) == "" {
		return false
	}
	_, err := normalizeQQCallbackURI(s.RedirectURI)
	return err == nil
}

func (s QQRuntimeSettings) Ready() bool {
	return s.Enabled && s.Configured()
}

type QQSettingsService struct {
	db     *gorm.DB
	secret []byte
}

func NewQQSettingsService(db *gorm.DB, secret string) *QQSettingsService {
	return &QQSettingsService{db: db, secret: []byte(secret)}
}

func (s *QQSettingsService) View(ctx context.Context) (*QQSettingsView, error) {
	runtime, err := s.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	configured := runtime.Configured()
	return &QQSettingsView{
		Enabled:          runtime.Enabled,
		Configured:       configured,
		Ready:            runtime.Ready(),
		AppID:            runtime.AppID,
		AppKeyConfigured: strings.TrimSpace(runtime.AppKey) != "",
		RedirectURI:      runtime.RedirectURI,
		FrontendBaseURL:  runtime.FrontendBaseURL,
		Scope:            runtime.Scope,
		UpdatedAt:        runtime.UpdatedAt,
		UpdatedBy:        runtime.UpdatedBy,
	}, nil
}

func (s *QQSettingsService) Runtime(ctx context.Context) (*QQRuntimeSettings, error) {
	runtime := &QQRuntimeSettings{Scope: "get_user_info"}
	var row QQSettings
	err := s.db.WithContext(ctx).Where("id = ?", qqSettingsRowID).First(&row).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return runtime, nil
		}
		return nil, err
	}
	runtime.Enabled = row.Enabled
	runtime.AppID = strings.TrimSpace(row.AppID)
	runtime.RedirectURI = strings.TrimSpace(row.RedirectURI)
	runtime.FrontendBaseURL = strings.TrimSpace(row.FrontendBaseURL)
	runtime.Scope = strings.TrimSpace(row.Scope)
	if runtime.Scope == "" {
		runtime.Scope = "get_user_info"
	}
	runtime.UpdatedAt = row.UpdatedAt
	runtime.UpdatedBy = row.UpdatedBy
	if strings.TrimSpace(row.AppKeyCipher) != "" {
		key, err := s.decrypt(row.AppKeyCipher)
		if err != nil {
			return nil, fmt.Errorf("读取 QQ AppKey 失败: %w", err)
		}
		runtime.AppKey = key
	}
	return runtime, nil
}

func (s *QQSettingsService) Save(
	ctx context.Context,
	req QQUpdateSettingsRequest,
	updatedBy string,
) (*QQSettingsView, error) {
	appID := strings.TrimSpace(req.AppID)
	if len([]rune(appID)) > 128 {
		return nil, errors.New("QQ AppID 不能超过 128 个字符")
	}
	redirectURI, err := normalizeQQCallbackURI(req.RedirectURI)
	if err != nil {
		return nil, err
	}
	frontendBaseURL, err := normalizeQQFrontendBaseURL(req.FrontendBaseURL)
	if err != nil {
		return nil, err
	}
	scope := strings.TrimSpace(req.Scope)
	if scope == "" {
		scope = "get_user_info"
	}
	if len([]rune(scope)) > 128 {
		return nil, errors.New("QQ 授权 Scope 不能超过 128 个字符")
	}

	var row QQSettings
	found := true
	if err := s.db.WithContext(ctx).Where("id = ?", qqSettingsRowID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			found = false
			row.ID = qqSettingsRowID
		} else {
			return nil, err
		}
	}

	if req.ClearAppKey {
		row.AppKeyCipher = ""
	} else if key := strings.TrimSpace(req.AppKey); key != "" {
		encrypted, err := s.encrypt(key)
		if err != nil {
			return nil, fmt.Errorf("QQ AppKey 加密失败: %w", err)
		}
		row.AppKeyCipher = encrypted
	}
	if req.Enabled {
		if appID == "" {
			return nil, errors.New("启用 QQ 登录时必须填写 AppID")
		}
		if strings.TrimSpace(row.AppKeyCipher) == "" {
			return nil, errors.New("启用 QQ 登录时必须填写 AppKey")
		}
		if redirectURI == "" {
			return nil, errors.New("启用 QQ 登录时必须填写网站回调地址")
		}
	}
	row.Enabled = req.Enabled
	row.AppID = appID
	row.RedirectURI = redirectURI
	row.FrontendBaseURL = frontendBaseURL
	row.Scope = scope
	row.UpdatedAt = time.Now().Format(qqTimeLayout)
	row.UpdatedBy = strings.TrimSpace(updatedBy)

	if found {
		if err := s.db.WithContext(ctx).Save(&row).Error; err != nil {
			return nil, err
		}
	} else if err := s.db.WithContext(ctx).Create(&row).Error; err != nil {
		return nil, err
	}
	return s.View(ctx)
}

func (s *QQSettingsService) PublicAvailability(
	ctx context.Context,
) (*QQPublicAvailability, error) {
	runtime, err := s.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	return &QQPublicAvailability{
		Enabled:    runtime.Ready(),
		Configured: runtime.Configured(),
	}, nil
}

func normalizeQQCallbackURI(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", nil
	}
	parsed, err := url.Parse(raw)
	if err != nil ||
		(parsed.Scheme != "http" && parsed.Scheme != "https") ||
		parsed.Host == "" {
		return "", errors.New("QQ 回调地址必须是有效的 http/https 完整地址")
	}
	if parsed.RawQuery != "" || parsed.Fragment != "" {
		return "", errors.New("QQ 回调地址不能包含查询参数或 # 片段")
	}
	if !strings.HasSuffix(strings.TrimRight(parsed.Path, "/"), "/auth/qq/callback") {
		return "", errors.New("QQ 回调地址路径必须以 /auth/qq/callback 结尾")
	}
	return parsed.String(), nil
}

func normalizeQQFrontendBaseURL(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", nil
	}
	parsed, err := url.Parse(raw)
	if err != nil ||
		(parsed.Scheme != "http" && parsed.Scheme != "https") ||
		parsed.Host == "" {
		return "", errors.New("前端登录页地址必须是有效的 http/https 地址")
	}
	if parsed.RawQuery != "" || parsed.Fragment != "" {
		return "", errors.New("前端登录页地址不能包含查询参数或 # 片段")
	}
	parsed.Path = strings.TrimRight(parsed.Path, "/")
	return parsed.String(), nil
}

func (s *QQSettingsService) encrypt(plain string) (string, error) {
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
	payload := gcm.Seal(nonce, nonce, []byte(plain), nil)
	return base64.StdEncoding.EncodeToString(payload), nil
}

func (s *QQSettingsService) decrypt(encoded string) (string, error) {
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
	nonceSize := gcm.NonceSize()
	if len(payload) < nonceSize {
		return "", errors.New("密文长度无效")
	}
	plain, err := gcm.Open(nil, payload[:nonceSize], payload[nonceSize:], nil)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}
