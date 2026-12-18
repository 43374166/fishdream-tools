package ai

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

	"FishDreamGo/internal/platform/config"
)

const aiSettingsRowID = 1

type Settings struct {
	ID                      uint   `gorm:"primaryKey;column:id" json:"id"`
	Provider                string `gorm:"size:32;not null;column:provider" json:"provider"`
	BaseURL                 string `gorm:"size:255;column:base_url" json:"baseUrl"`
	Model                   string `gorm:"size:100;column:model" json:"model"`
	APIKeyCipher            string `gorm:"type:text;column:api_key_cipher" json:"-"`
	TimeoutSeconds          int    `gorm:"column:timeout_seconds" json:"timeoutSeconds"`
	MaxInputChars           int    `gorm:"column:max_input_chars" json:"maxInputChars"`
	ContractSystemPrompt    string `gorm:"type:longtext;column:contract_system_prompt" json:"contractSystemPrompt"`
	OCRSystemPrompt         string `gorm:"type:longtext;column:ocr_system_prompt" json:"ocrSystemPrompt"`
	ContractDraftPrompt     string `gorm:"type:longtext;column:contract_draft_prompt" json:"contractDraftPrompt"`
	MarkdownImagePrompt     string `gorm:"type:longtext;column:markdown_image_prompt" json:"markdownImagePrompt"`
	MarkdownDocumentPrompt  string `gorm:"type:longtext;column:markdown_document_prompt" json:"markdownDocumentPrompt"`
	PhotoPlanStageOnePrompt string `gorm:"type:longtext;column:photo_plan_stage1_prompt" json:"photoPlanStageOnePrompt"`
	PhotoPlanStageTwoPrompt string `gorm:"type:longtext;column:photo_plan_stage2_prompt" json:"photoPlanStageTwoPrompt"`
	VideoPlanStageOnePrompt string `gorm:"type:longtext;column:video_plan_stage1_prompt" json:"videoPlanStageOnePrompt"`
	VideoPlanStageTwoPrompt string `gorm:"type:longtext;column:video_plan_stage2_prompt" json:"videoPlanStageTwoPrompt"`
	PPTGeneratePrompt       string `gorm:"type:longtext;column:ppt_generate_prompt" json:"pptGeneratePrompt"`
	WechatArticlePrompt     string `gorm:"type:longtext;column:wechat_article_prompt" json:"wechatArticlePrompt"`
	DataAnalysisPrompt      string `gorm:"type:longtext;column:data_analysis_prompt" json:"dataAnalysisPrompt"`
	UpdatedAt               string `gorm:"size:32;column:updated_at" json:"updatedAt"`
	UpdatedBy               string `gorm:"size:100;column:updated_by" json:"updatedBy"`
}

func (Settings) TableName() string {
	return "ai_settings"
}

type EffectiveSettings struct {
	Config                  config.AIConfig
	ContractSystemPrompt    string
	OCRSystemPrompt         string
	ContractDraftPrompt     string
	MarkdownImagePrompt     string
	MarkdownDocumentPrompt  string
	PhotoPlanStageOnePrompt string
	PhotoPlanStageTwoPrompt string
	VideoPlanStageOnePrompt string
	VideoPlanStageTwoPrompt string
	PPTGeneratePrompt       string
	WechatArticlePrompt     string
	DataAnalysisPrompt      string
	UpdatedAt               string
	UpdatedBy               string
}

type SettingsView struct {
	Provider                       string `json:"provider"`
	BaseURL                        string `json:"baseUrl"`
	Model                          string `json:"model"`
	APIKeyConfigured               bool   `json:"apiKeyConfigured"`
	APIKeySource                   string `json:"apiKeySource"`
	TimeoutSeconds                 int    `json:"timeoutSeconds"`
	MaxInputChars                  int    `json:"maxInputChars"`
	ContractSystemPrompt           string `json:"contractSystemPrompt"`
	OCRSystemPrompt                string `json:"ocrSystemPrompt"`
	ContractDraftPrompt            string `json:"contractDraftPrompt"`
	MarkdownImagePrompt            string `json:"markdownImagePrompt"`
	MarkdownDocumentPrompt         string `json:"markdownDocumentPrompt"`
	PhotoPlanStageOnePrompt        string `json:"photoPlanStageOnePrompt"`
	PhotoPlanStageTwoPrompt        string `json:"photoPlanStageTwoPrompt"`
	VideoPlanStageOnePrompt        string `json:"videoPlanStageOnePrompt"`
	VideoPlanStageTwoPrompt        string `json:"videoPlanStageTwoPrompt"`
	PPTGeneratePrompt              string `json:"pptGeneratePrompt"`
	WechatArticlePrompt            string `json:"wechatArticlePrompt"`
	DataAnalysisPrompt             string `json:"dataAnalysisPrompt"`
	DefaultContractPrompt          string `json:"defaultContractPrompt"`
	DefaultOCRPrompt               string `json:"defaultOCRPrompt"`
	DefaultContractDraftPrompt     string `json:"defaultContractDraftPrompt"`
	DefaultMarkdownImagePrompt     string `json:"defaultMarkdownImagePrompt"`
	DefaultMarkdownDocumentPrompt  string `json:"defaultMarkdownDocumentPrompt"`
	DefaultPhotoPlanStageOnePrompt string `json:"defaultPhotoPlanStageOnePrompt"`
	DefaultPhotoPlanStageTwoPrompt string `json:"defaultPhotoPlanStageTwoPrompt"`
	DefaultVideoPlanStageOnePrompt string `json:"defaultVideoPlanStageOnePrompt"`
	DefaultVideoPlanStageTwoPrompt string `json:"defaultVideoPlanStageTwoPrompt"`
	DefaultPPTGeneratePrompt       string `json:"defaultPptGeneratePrompt"`
	DefaultWechatArticlePrompt     string `json:"defaultWechatArticlePrompt"`
	DefaultDataAnalysisPrompt      string `json:"defaultDataAnalysisPrompt"`
	UpdatedAt                      string `json:"updatedAt"`
	UpdatedBy                      string `json:"updatedBy"`
}

type UpdateSettingsRequest struct {
	Provider                string `json:"provider" binding:"required"`
	BaseURL                 string `json:"baseUrl" binding:"required"`
	Model                   string `json:"model" binding:"required"`
	APIKey                  string `json:"apiKey"`
	ClearAPIKey             bool   `json:"clearApiKey"`
	TimeoutSeconds          int    `json:"timeoutSeconds"`
	MaxInputChars           int    `json:"maxInputChars"`
	ContractSystemPrompt    string `json:"contractSystemPrompt"`
	OCRSystemPrompt         string `json:"ocrSystemPrompt"`
	ContractDraftPrompt     string `json:"contractDraftPrompt"`
	MarkdownImagePrompt     string `json:"markdownImagePrompt"`
	MarkdownDocumentPrompt  string `json:"markdownDocumentPrompt"`
	PhotoPlanStageOnePrompt string `json:"photoPlanStageOnePrompt"`
	PhotoPlanStageTwoPrompt string `json:"photoPlanStageTwoPrompt"`
	VideoPlanStageOnePrompt string `json:"videoPlanStageOnePrompt"`
	VideoPlanStageTwoPrompt string `json:"videoPlanStageTwoPrompt"`
	PPTGeneratePrompt       string `json:"pptGeneratePrompt"`
	WechatArticlePrompt     string `json:"wechatArticlePrompt"`
	DataAnalysisPrompt      string `json:"dataAnalysisPrompt"`
}

type SettingsService struct {
	db       *gorm.DB
	defaults config.AIConfig
	secret   []byte
}

func NewSettingsService(db *gorm.DB, defaults config.AIConfig, secret string) *SettingsService {
	return &SettingsService{db: db, defaults: defaults, secret: []byte(secret)}
}

func (s *SettingsService) View(ctx context.Context) (*SettingsView, error) {
	effective, source, err := s.load(ctx)
	if err != nil {
		return nil, err
	}
	return &SettingsView{
		Provider:                       "deepseek",
		BaseURL:                        effective.Config.DeepSeekBaseURL,
		Model:                          effective.Config.DeepSeekModel,
		APIKeyConfigured:               effective.Config.Enabled(),
		APIKeySource:                   source,
		TimeoutSeconds:                 int(effective.Config.RequestTimeout.Seconds()),
		MaxInputChars:                  effective.Config.MaxInputChars,
		ContractSystemPrompt:           effective.ContractSystemPrompt,
		OCRSystemPrompt:                effective.OCRSystemPrompt,
		ContractDraftPrompt:            effective.ContractDraftPrompt,
		MarkdownImagePrompt:            effective.MarkdownImagePrompt,
		MarkdownDocumentPrompt:         effective.MarkdownDocumentPrompt,
		PhotoPlanStageOnePrompt:        effective.PhotoPlanStageOnePrompt,
		PhotoPlanStageTwoPrompt:        effective.PhotoPlanStageTwoPrompt,
		VideoPlanStageOnePrompt:        effective.VideoPlanStageOnePrompt,
		VideoPlanStageTwoPrompt:        effective.VideoPlanStageTwoPrompt,
		PPTGeneratePrompt:              effective.PPTGeneratePrompt,
		WechatArticlePrompt:            effective.WechatArticlePrompt,
		DataAnalysisPrompt:             effective.DataAnalysisPrompt,
		DefaultContractPrompt:          DefaultContractSystemPrompt,
		DefaultOCRPrompt:               DefaultOCRSystemPrompt,
		DefaultContractDraftPrompt:     DefaultContractDraftPrompt,
		DefaultMarkdownImagePrompt:     DefaultMarkdownImagePrompt,
		DefaultMarkdownDocumentPrompt:  DefaultMarkdownDocumentPrompt,
		DefaultPhotoPlanStageOnePrompt: DefaultPhotoPlanStageOnePrompt,
		DefaultPhotoPlanStageTwoPrompt: DefaultPhotoPlanStageTwoPrompt,
		DefaultVideoPlanStageOnePrompt: DefaultVideoPlanStageOnePrompt,
		DefaultVideoPlanStageTwoPrompt: DefaultVideoPlanStageTwoPrompt,
		DefaultPPTGeneratePrompt:       DefaultPPTGeneratePrompt,
		DefaultWechatArticlePrompt:     DefaultWechatArticlePrompt,
		DefaultDataAnalysisPrompt:      DefaultDataAnalysisPrompt,
		UpdatedAt:                      effective.UpdatedAt,
		UpdatedBy:                      effective.UpdatedBy,
	}, nil
}

func (s *SettingsService) Runtime(ctx context.Context) (*EffectiveSettings, error) {
	effective, _, err := s.load(ctx)
	return effective, err
}

func (s *SettingsService) Save(ctx context.Context, req UpdateSettingsRequest, updatedBy string) (*SettingsView, error) {
	provider := strings.ToLower(strings.TrimSpace(req.Provider))
	if provider == "" {
		provider = "deepseek"
	}
	if provider != "deepseek" {
		return nil, errors.New("当前仅支持 DeepSeek 服务商")
	}
	baseURL := strings.TrimRight(strings.TrimSpace(req.BaseURL), "/")
	parsed, err := url.Parse(baseURL)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return nil, errors.New("Base URL 必须是有效的 http/https 地址")
	}
	modelName := strings.TrimSpace(req.Model)
	if modelName == "" {
		return nil, errors.New("模型名称不能为空")
	}
	if req.TimeoutSeconds < 10 || req.TimeoutSeconds > 600 {
		return nil, errors.New("请求超时必须在 10-600 秒之间")
	}
	if req.MaxInputChars < 1000 || req.MaxInputChars > 200000 {
		return nil, errors.New("最大输入字符数必须在 1000-200000 之间")
	}

	var row Settings
	found := true
	if err := s.db.WithContext(ctx).Where("id = ?", aiSettingsRowID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			found = false
			row.ID = aiSettingsRowID
		} else {
			return nil, err
		}
	}

	row.Provider = provider
	row.BaseURL = baseURL
	row.Model = modelName
	row.TimeoutSeconds = req.TimeoutSeconds
	row.MaxInputChars = req.MaxInputChars
	row.ContractSystemPrompt = fallback(strings.TrimSpace(req.ContractSystemPrompt), DefaultContractSystemPrompt)
	row.OCRSystemPrompt = fallback(strings.TrimSpace(req.OCRSystemPrompt), DefaultOCRSystemPrompt)
	row.ContractDraftPrompt = fallback(strings.TrimSpace(req.ContractDraftPrompt), DefaultContractDraftPrompt)
	row.MarkdownImagePrompt = fallback(strings.TrimSpace(req.MarkdownImagePrompt), DefaultMarkdownImagePrompt)
	row.MarkdownDocumentPrompt = fallback(strings.TrimSpace(req.MarkdownDocumentPrompt), DefaultMarkdownDocumentPrompt)
	row.PhotoPlanStageOnePrompt = fallback(strings.TrimSpace(req.PhotoPlanStageOnePrompt), DefaultPhotoPlanStageOnePrompt)
	row.PhotoPlanStageTwoPrompt = fallback(strings.TrimSpace(req.PhotoPlanStageTwoPrompt), DefaultPhotoPlanStageTwoPrompt)
	row.VideoPlanStageOnePrompt = fallback(strings.TrimSpace(req.VideoPlanStageOnePrompt), DefaultVideoPlanStageOnePrompt)
	row.VideoPlanStageTwoPrompt = fallback(strings.TrimSpace(req.VideoPlanStageTwoPrompt), DefaultVideoPlanStageTwoPrompt)
	row.PPTGeneratePrompt = fallback(strings.TrimSpace(req.PPTGeneratePrompt), DefaultPPTGeneratePrompt)
	row.WechatArticlePrompt = fallback(strings.TrimSpace(req.WechatArticlePrompt), DefaultWechatArticlePrompt)
	row.DataAnalysisPrompt = fallback(strings.TrimSpace(req.DataAnalysisPrompt), DefaultDataAnalysisPrompt)
	row.UpdatedAt = time.Now().Format("2006-01-02 15:04:05")
	row.UpdatedBy = updatedBy

	if req.ClearAPIKey {
		row.APIKeyCipher = ""
	} else if strings.TrimSpace(req.APIKey) != "" {
		encrypted, err := s.encrypt(strings.TrimSpace(req.APIKey))
		if err != nil {
			return nil, fmt.Errorf("API Key 加密失败: %w", err)
		}
		row.APIKeyCipher = encrypted
	}

	if found {
		if err := s.db.WithContext(ctx).Save(&row).Error; err != nil {
			return nil, err
		}
	} else {
		if err := s.db.WithContext(ctx).Create(&row).Error; err != nil {
			return nil, err
		}
	}
	return s.View(ctx)
}

func (s *SettingsService) load(ctx context.Context) (*EffectiveSettings, string, error) {
	effective := &EffectiveSettings{
		Config: config.AIConfig{
			DeepSeekAPIKey:  s.defaults.DeepSeekAPIKey,
			DeepSeekBaseURL: s.defaults.DeepSeekBaseURL,
			DeepSeekModel:   s.defaults.DeepSeekModel,
			RequestTimeout:  s.defaults.RequestTimeout,
			MaxInputChars:   s.defaults.MaxInputChars,
		},
		ContractSystemPrompt:    DefaultContractSystemPrompt,
		OCRSystemPrompt:         DefaultOCRSystemPrompt,
		ContractDraftPrompt:     DefaultContractDraftPrompt,
		MarkdownImagePrompt:     DefaultMarkdownImagePrompt,
		MarkdownDocumentPrompt:  DefaultMarkdownDocumentPrompt,
		PhotoPlanStageOnePrompt: DefaultPhotoPlanStageOnePrompt,
		PhotoPlanStageTwoPrompt: DefaultPhotoPlanStageTwoPrompt,
		VideoPlanStageOnePrompt: DefaultVideoPlanStageOnePrompt,
		VideoPlanStageTwoPrompt: DefaultVideoPlanStageTwoPrompt,
		PPTGeneratePrompt:       DefaultPPTGeneratePrompt,
		WechatArticlePrompt:     DefaultWechatArticlePrompt,
		DataAnalysisPrompt:      DefaultDataAnalysisPrompt,
	}
	source := "environment"
	if effective.Config.DeepSeekAPIKey == "" {
		source = "none"
	}
	if effective.Config.DeepSeekBaseURL == "" {
		effective.Config.DeepSeekBaseURL = "https://api.deepseek.com"
	}
	if effective.Config.DeepSeekModel == "" {
		effective.Config.DeepSeekModel = "deepseek-chat"
	}
	if effective.Config.RequestTimeout <= 0 {
		effective.Config.RequestTimeout = 180 * time.Second
	}
	if effective.Config.MaxInputChars <= 0 {
		effective.Config.MaxInputChars = 72000
	}

	var row Settings
	if err := s.db.WithContext(ctx).Where("id = ?", aiSettingsRowID).First(&row).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return effective, source, nil
		}
		return nil, source, err
	}
	effective.Config.DeepSeekBaseURL = fallback(row.BaseURL, effective.Config.DeepSeekBaseURL)
	effective.Config.DeepSeekModel = fallback(row.Model, effective.Config.DeepSeekModel)
	if row.TimeoutSeconds > 0 {
		effective.Config.RequestTimeout = time.Duration(row.TimeoutSeconds) * time.Second
	}
	if row.MaxInputChars > 0 {
		effective.Config.MaxInputChars = row.MaxInputChars
	}
	effective.ContractSystemPrompt = fallback(row.ContractSystemPrompt, DefaultContractSystemPrompt)
	effective.OCRSystemPrompt = fallback(row.OCRSystemPrompt, DefaultOCRSystemPrompt)
	effective.ContractDraftPrompt = fallback(row.ContractDraftPrompt, DefaultContractDraftPrompt)
	effective.MarkdownImagePrompt = fallback(row.MarkdownImagePrompt, DefaultMarkdownImagePrompt)
	effective.MarkdownDocumentPrompt = fallback(row.MarkdownDocumentPrompt, DefaultMarkdownDocumentPrompt)
	effective.PhotoPlanStageOnePrompt = fallback(row.PhotoPlanStageOnePrompt, DefaultPhotoPlanStageOnePrompt)
	effective.PhotoPlanStageTwoPrompt = fallback(row.PhotoPlanStageTwoPrompt, DefaultPhotoPlanStageTwoPrompt)
	effective.VideoPlanStageOnePrompt = fallback(row.VideoPlanStageOnePrompt, DefaultVideoPlanStageOnePrompt)
	effective.VideoPlanStageTwoPrompt = fallback(row.VideoPlanStageTwoPrompt, DefaultVideoPlanStageTwoPrompt)
	effective.PPTGeneratePrompt = fallback(row.PPTGeneratePrompt, DefaultPPTGeneratePrompt)
	effective.WechatArticlePrompt = fallback(row.WechatArticlePrompt, DefaultWechatArticlePrompt)
	effective.DataAnalysisPrompt = fallback(row.DataAnalysisPrompt, DefaultDataAnalysisPrompt)
	effective.UpdatedAt = row.UpdatedAt
	effective.UpdatedBy = row.UpdatedBy

	if row.APIKeyCipher != "" {
		key, err := s.decrypt(row.APIKeyCipher)
		if err != nil {
			return nil, source, fmt.Errorf("读取已保存的 DeepSeek API Key 失败: %w", err)
		}
		effective.Config.DeepSeekAPIKey = key
		source = "admin"
	}
	return effective, source, nil
}

func (s *SettingsService) encrypt(plain string) (string, error) {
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

func (s *SettingsService) decrypt(encoded string) (string, error) {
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
		return "", errors.New("encrypted value is truncated")
	}
	nonce, ciphertext := payload[:gcm.NonceSize()], payload[gcm.NonceSize():]
	plain, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}
