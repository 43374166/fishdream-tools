package wechatarticle

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"mime/multipart"
	"net/http"
	"path"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"gorm.io/gorm"

	"FishDreamGo/internal/ai"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/reusecache"
)

var (
	ErrInvalidInput       = errors.New("参数不合法")
	ErrInvalidAIOutput    = errors.New("AI 返回的文章结构不符合要求，请重试")
	ErrWeChatUploadFailed = errors.New("微信素材上传失败")
)

type Service struct {
	db       *gorm.DB
	settings *ai.SettingsService
	cache    *reusecache.Store
	wechat   *WeChatMaterialClient
	now      func() time.Time
}

func NewService(
	db *gorm.DB,
	aiConfig config.AIConfig,
	secret string,
	wechatConfig config.WeChatConfig,
) *Service {
	appID, appSecret := wechatConfig.MaterialCredentials()
	return &Service{
		db:       db,
		settings: ai.NewSettingsService(db, aiConfig, secret),
		cache:    reusecache.New(db),
		wechat:   NewWeChatMaterialClient(appID, appSecret),
		now:      time.Now,
	}
}

func (s *Service) Generate(
	ctx context.Context,
	userID int,
	req GenerateRequest,
) (*GenerateResponse, error) {
	if err := membership.NewService(s.db).Require(ctx, userID, membership.FeatureWechatArticleAI); err != nil {
		return nil, err
	}
	normalized, err := normalizeGenerateRequest(req)
	if err != nil {
		return nil, err
	}

	cacheKey := reusecache.HashKey(
		"wechat-article-ai-v1",
		normalized.Topic,
		normalized.Outline,
		normalized.Tone,
		normalized.Theme,
	)
	var cached GenerateResponse
	if hit, err := s.cache.Get(ctx, userID, ReuseModuleAI, cacheKey, &cached); err != nil {
		return nil, err
	} else if hit {
		cached.Cached = true
		if cached.Assets == nil {
			cached.Assets = map[string]AssetItem{}
		}
		s.recordGeneration(ctx, userID, normalized, &cached)
		return &cached, nil
	}

	effective, err := s.settings.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	client := ai.NewDeepSeekClient(effective.Config)
	if !client.Enabled() {
		doc := buildMockArticle(normalized)
		response := &GenerateResponse{
			Title:  doc.Title,
			Blocks: doc.Blocks,
			Assets: map[string]AssetItem{},
			Theme:  doc.Theme,
			Usage:  Usage{Model: "template"},
			Mock:   true,
			Notice: "AI 服务尚未配置，当前使用本地结构化示例生成；配置 AI 后会自动切换为智能生成。",
		}
		s.recordGeneration(ctx, userID, normalized, response)
		return response, nil
	}

	raw, usage, err := client.ChatJSON(
		ctx,
		effective.WechatArticlePrompt,
		buildGenerateUserPrompt(normalized),
		7000,
	)
	if err != nil {
		return nil, err
	}
	doc, err := parseAndValidateGeneratedArticle(raw, normalized.Theme)
	if err != nil {
		return nil, err
	}
	response := &GenerateResponse{
		Title:  doc.Title,
		Blocks: doc.Blocks,
		Assets: map[string]AssetItem{},
		Theme:  doc.Theme,
		Usage: Usage{
			PromptTokens:     usage.PromptTokens,
			CompletionTokens: usage.CompletionTokens,
			Model:            client.Model(),
		},
	}
	s.recordGeneration(ctx, userID, normalized, response)
	_ = s.cache.Put(ctx, userID, ReuseModuleAI, cacheKey, response, reusecache.Metadata{
		Model:            response.Usage.Model,
		PromptTokens:     response.Usage.PromptTokens,
		CompletionTokens: response.Usage.CompletionTokens,
	})
	return response, nil
}

func (s *Service) ListAssets(ctx context.Context, userID int) ([]AssetItem, error) {
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	var rows []Asset
	if err := s.db.WithContext(ctx).
		Where("user_id = ?", userID).
		Order("created_at DESC, id DESC").
		Limit(100).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	items := make([]AssetItem, 0, len(rows))
	for _, row := range rows {
		items = append(items, assetItemFromModel(row))
	}
	return items, nil
}

func (s *Service) UploadAsset(
	ctx context.Context,
	userID int,
	file *multipart.FileHeader,
) (*AssetItem, error) {
	data, width, height, filename, err := validateAssetFile(file)
	if err != nil {
		return nil, err
	}
	assetID, err := randomAssetID()
	if err != nil {
		return nil, err
	}

	status := AssetStatusMock
	wxURL := mockWxURL(assetID)
	if s.wechat != nil && s.wechat.Enabled() {
		uploadedURL, err := s.wechat.UploadImage(ctx, filename, data)
		if err != nil {
			return nil, fmt.Errorf("%w：%v", ErrWeChatUploadFailed, err)
		}
		wxURL = uploadedURL
		status = AssetStatusUploaded
	}

	now := s.now().Format(timeLayout)
	record := &Asset{
		AssetID:   assetID,
		UserID:    userID,
		Filename:  filename,
		WxURL:     wxURL,
		Width:     width,
		Height:    height,
		Status:    status,
		CreatedAt: now,
	}
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	if err := s.db.WithContext(ctx).Create(record).Error; err != nil {
		return nil, fmt.Errorf("保存素材记录失败: %w", err)
	}
	item := assetItemFromModel(*record)
	return &item, nil
}

func (s *Service) SanitizeHTML(_ context.Context, raw string) (string, error) {
	return SanitizeHTML(raw)
}

func assetItemFromModel(row Asset) AssetItem {
	return AssetItem{
		AssetID:   row.AssetID,
		Filename:  row.Filename,
		WxURL:     row.WxURL,
		Width:     row.Width,
		Height:    row.Height,
		Status:    row.Status,
		CreatedAt: row.CreatedAt,
	}
}

func validateAssetFile(file *multipart.FileHeader) ([]byte, int, int, string, error) {
	if file == nil {
		return nil, 0, 0, "", fmt.Errorf("%w: 请选择图片文件", ErrInvalidInput)
	}
	if file.Size > MaxAssetUploadBytes {
		return nil, 0, 0, "", fmt.Errorf("%w: 图片不能超过 8MB", ErrInvalidInput)
	}
	src, err := file.Open()
	if err != nil {
		return nil, 0, 0, "", fmt.Errorf("%w: 无法读取上传图片", ErrInvalidInput)
	}
	defer src.Close()
	data, err := io.ReadAll(io.LimitReader(src, MaxAssetUploadBytes+1))
	if err != nil {
		return nil, 0, 0, "", fmt.Errorf("%w: 读取上传图片失败", ErrInvalidInput)
	}
	if len(data) == 0 {
		return nil, 0, 0, "", fmt.Errorf("%w: 图片内容为空", ErrInvalidInput)
	}
	if len(data) > MaxAssetUploadBytes {
		return nil, 0, 0, "", fmt.Errorf("%w: 图片不能超过 8MB", ErrInvalidInput)
	}

	mime := http.DetectContentType(data)
	format := ""
	switch mime {
	case "image/jpeg":
		format = "jpeg"
	case "image/png":
		format = "png"
	default:
		return nil, 0, 0, "", fmt.Errorf("%w: 仅支持 JPG、PNG 图片", ErrInvalidInput)
	}
	cfg, decodedFormat, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || decodedFormat != format {
		return nil, 0, 0, "", fmt.Errorf("%w: 图片文件损坏或格式不受支持", ErrInvalidInput)
	}
	if cfg.Width < 1 || cfg.Height < 1 ||
		cfg.Width > MaxAssetDimension || cfg.Height > MaxAssetDimension ||
		int64(cfg.Width)*int64(cfg.Height) > MaxAssetPixels {
		return nil, 0, 0, "", fmt.Errorf("%w: 图片尺寸过大，请压缩后重试", ErrInvalidInput)
	}
	filename := sanitizeAssetFilename(file.Filename, format)
	return data, cfg.Width, cfg.Height, filename, nil
}

func sanitizeAssetFilename(raw, format string) string {
	base := path.Base(strings.ReplaceAll(strings.TrimSpace(raw), "\\", "/"))
	if base == "." || base == "/" || base == "" {
		base = "image"
	}
	ext := path.Ext(base)
	stem := strings.TrimSuffix(base, ext)
	var safe strings.Builder
	for _, r := range stem {
		switch {
		case unicode.IsLetter(r), unicode.IsDigit(r), r == '-', r == '_', r == '.':
			safe.WriteRune(r)
		}
	}
	stem = strings.Trim(safe.String(), ".")
	if utf8.RuneCountInString(stem) == 0 {
		stem = "image"
	}
	stem = truncateRunes(stem, 60)
	if format == "png" {
		return stem + ".png"
	}
	return stem + ".jpg"
}

func randomAssetID() (string, error) {
	buffer := make([]byte, 12)
	if _, err := rand.Read(buffer); err != nil {
		return "", errors.New("生成素材编号失败")
	}
	return "wa_" + hex.EncodeToString(buffer), nil
}
