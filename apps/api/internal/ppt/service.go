package ppt

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"path/filepath"
	"regexp"
	"strings"
	"unicode/utf8"

	"gorm.io/gorm"

	"FishDreamGo/internal/ai"
	"FishDreamGo/internal/file"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/reusecache"
)

const (
	defaultTitle   = "AI 生成演示"
	maxSourceRunes = 500000
	maxSlides      = 20
)

var (
	ErrInvalidInput   = errors.New("参数不合法")
	ErrOCRRequired    = errors.New("该文件没有可直接提取的文字，请先完成 OCR 识别")
	pageMarkerPattern = regexp.MustCompile(`(?i)^(#{1,6}\s*)?(第\s*[0-9一二三四五六七八九十]+\s*页(\s*共\s*[0-9一二三四五六七八九十]+\s*页)?|page\s*[0-9]+(\s*(of|/)\s*[0-9]+)?|[0-9]+\s*/\s*[0-9]+)$`)
)

type Service struct {
	db        *gorm.DB
	extractor *ai.DocumentExtractor
	settings  *ai.SettingsService
	cache     *reusecache.Store
}

func NewService(
	db *gorm.DB,
	upload config.UploadConfig,
	aiConfig config.AIConfig,
	secret string,
) *Service {
	return &Service{
		db:        db,
		extractor: ai.NewDocumentExtractor(upload),
		settings:  ai.NewSettingsService(db, aiConfig, secret),
		cache:     reusecache.New(db),
	}
}

func (s *Service) Extract(ctx context.Context, userID int, req ExtractRequest) (*ExtractResponse, error) {
	var sourceFile file.FileInfo
	if err := s.db.WithContext(ctx).
		Where("id = ? AND owner_id = ? AND is_deleted = 0", req.FileID, userID).
		First(&sourceFile).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("原文件不存在或无权访问")
		}
		return nil, err
	}

	ext := strings.ToLower(filepath.Ext(sourceFile.FileName))
	if ext == "" {
		ext = strings.ToLower(sourceFile.Ext)
	}
	cacheKey := reusecache.HashKey("ppt-source-v1", sourceFile.ID, sourceFile.FileHash, ext)
	var cached ExtractResponse
	if hit, err := s.cache.Get(ctx, userID, "ppt_source_extract", cacheKey, &cached); err != nil {
		return nil, err
	} else if hit {
		cached.Cached = true
		return &cached, nil
	}
	text := normalizeExtractedText(req.ExtractedText)
	format := strings.TrimPrefix(ext, ".")
	pages := 0
	warnings := make([]string, 0)
	if text == "" {
		if isImageExtension(ext) {
			return nil, ErrOCRRequired
		}
		extracted, err := s.extractor.Extract(ctx, &sourceFile)
		if err != nil {
			if errors.Is(err, ai.ErrScannedDocument) {
				return nil, ErrOCRRequired
			}
			return nil, fmt.Errorf("解析演示源文件失败: %w", err)
		}
		text = normalizeExtractedText(extracted.Text)
		format = extracted.Format
		pages = extracted.Pages
		warnings = append(warnings, extracted.Warnings...)
	}
	if utf8.RuneCountInString(text) < 20 {
		return nil, fmt.Errorf("%w: 文件中的可用文字过少，请上传更清晰的内容", ErrOCRRequired)
	}
	if utf8.RuneCountInString(text) > maxSourceRunes {
		text = truncateRunes(text, maxSourceRunes)
		warnings = append(warnings, "源内容过长，已截断到系统上限")
	}
	response := &ExtractResponse{
		Text:      text,
		Title:     titleFromFileName(sourceFile.FileName),
		Format:    format,
		Pages:     pages,
		CharCount: utf8.RuneCountInString(text),
		Warnings:  warnings,
	}
	_ = s.cache.Put(ctx, userID, "ppt_source_extract", cacheKey, response, reusecache.Metadata{})
	return response, nil
}

func (s *Service) Generate(ctx context.Context, userID int, req GenerateRequest) (*GenerateResponse, error) {
	if err := membership.NewService(s.db).Require(ctx, userID, membership.FeaturePPTAI); err != nil {
		return nil, err
	}
	effective, err := s.settings.Runtime(ctx)
	if err != nil {
		return nil, err
	}

	source := normalizeExtractedText(req.SourceText)
	req.Topic = strings.TrimSpace(req.Topic)
	req.Title = strings.TrimSpace(req.Title)
	req.Audience = strings.TrimSpace(req.Audience)
	req.Requirements = strings.TrimSpace(req.Requirements)
	req.Style = strings.TrimSpace(req.Style)
	req.Language = strings.TrimSpace(req.Language)
	req.SourceName = strings.TrimSpace(req.SourceName)
	if source == "" && req.Topic == "" && req.Title == "" && req.Requirements == "" {
		return nil, fmt.Errorf("%w: 请上传文件、粘贴内容，或填写演示主题", ErrInvalidInput)
	}
	if utf8.RuneCountInString(req.Requirements) > 12000 {
		return nil, fmt.Errorf("%w: 补充要求不能超过 12000 个字符", ErrInvalidInput)
	}
	if req.SlideCount > 0 && req.SlideCount < 6 {
		req.SlideCount = 6
	}
	if req.SlideCount > 18 {
		req.SlideCount = 18
	}
	if strings.TrimSpace(req.Language) == "" {
		req.Language = "简体中文"
	}
	if strings.TrimSpace(req.Style) == "" {
		req.Style = "business_blue"
	}

	budget := effective.Config.MaxInputChars - 5000
	if budget < 2000 {
		budget = 2000
	}
	cacheSource := source
	if utf8.RuneCountInString(cacheSource) > budget {
		cacheSource = truncateRunes(cacheSource, budget)
	}
	cacheReq := req
	cacheReq.SourceText = cacheSource
	cacheKey := reusecache.HashKey("ppt-generate-v1", cacheReq)
	var cached GenerateResponse
	if hit, err := s.cache.Get(ctx, userID, "ppt_generate", cacheKey, &cached); err != nil {
		return nil, err
	} else if hit {
		cached.Cached = true
		return &cached, nil
	}

	client := ai.NewDeepSeekClient(effective.Config)
	if !client.Enabled() {
		return nil, ai.ErrProviderNotConfigured
	}

	systemPrompt := effective.PPTGeneratePrompt
	userPrompt, inputTruncated := buildGeneratePrompt(req, source, effective.Config.MaxInputChars)
	raw, usage, err := client.ChatJSON(ctx, systemPrompt, userPrompt, 8192)
	if err != nil {
		return nil, err
	}
	deck, err := parseDeck(raw)
	if err != nil {
		return nil, errors.New("模型返回的 PPT 结构无效，请重试")
	}
	normalizeDeck(&deck, req, inputTruncated)
	response := &GenerateResponse{
		Deck: deck,
		Usage: Usage{
			PromptTokens:     usage.PromptTokens,
			CompletionTokens: usage.CompletionTokens,
			Model:            client.Model(),
		},
	}
	_ = s.cache.Put(ctx, userID, "ppt_generate", cacheKey, response, reusecache.Metadata{
		Model:            response.Usage.Model,
		PromptTokens:     response.Usage.PromptTokens,
		CompletionTokens: response.Usage.CompletionTokens,
	})
	return response, nil
}

func buildGeneratePrompt(req GenerateRequest, source string, maxInputChars int) (string, bool) {
	budget := maxInputChars - 5000
	if budget < 2000 {
		budget = 2000
	}
	truncated := false
	if utf8.RuneCountInString(source) > budget {
		source = truncateRunes(source, budget)
		truncated = true
	}
	sourceName := strings.TrimSpace(req.SourceName)
	if sourceName == "" {
		sourceName = "用户提供的内容"
	}
	sourceBlock := source
	if sourceBlock == "" {
		sourceBlock = "（未上传源文件，请根据主题与补充要求策划一套完整演示）"
	}
	targetPages := fmt.Sprintf("%d 页（包含封面和结束页，尽量严格接近）", req.SlideCount)
	if req.SlideCount <= 0 {
		targetPages = "根据内容复杂度自动决定，建议 8-14 页（包含封面和结束页，不设固定页数）"
	}
	prompt := fmt.Sprintf(`请生成一套演示文稿。

演示标题：%s
演示主题：%s
目标受众：%s
目标页数：%s
视觉主题：%s
语言：%s
补充要求：%s
源材料名称：%s

源材料：
%s

只输出合法 JSON：
{
  "title": "演示标题",
  "subtitle": "副标题或一句话说明",
  "theme": "%s",
  "summary": "整套演示的核心摘要",
  "keywords": ["关键词1", "关键词2"],
  "slides": [
    {
      "type": "cover|agenda|section|content|cards|metrics|timeline|quote|closing",
      "title": "页标题",
      "subtitle": "副标题，可为空",
      "bullets": ["要点，最多 5 条"],
      "items": [
        {"title": "小标题", "description": "说明", "value": "指标或阶段"}
      ],
      "speakerNotes": "演讲备注"
    }
  ]
}`,
		fallback(req.Title, fallback(req.Topic, defaultTitle)),
		fallback(req.Topic, fallback(req.Title, "根据源材料提炼核心观点")),
		fallback(req.Audience, "通用专业听众"),
		targetPages,
		req.Style,
		req.Language,
		fallback(req.Requirements, "结构清晰、重点突出、适合正式演示"),
		sourceName,
		sourceBlock,
		req.Style,
	)
	return prompt, truncated
}

func parseDeck(raw string) (Deck, error) {
	var deck Deck
	if err := json.Unmarshal([]byte(stripJSONFence(raw)), &deck); err != nil {
		return deck, err
	}
	if len(deck.Slides) == 0 {
		return deck, errors.New("empty slides")
	}
	return deck, nil
}

func normalizeDeck(deck *Deck, req GenerateRequest, inputTruncated bool) {
	deck.Title = clipText(fallback(deck.Title, fallback(req.Title, fallback(req.Topic, defaultTitle))), 80)
	deck.Subtitle = clipText(deck.Subtitle, 160)
	deck.Theme = normalizeTheme(fallback(deck.Theme, req.Style))
	deck.Summary = clipText(deck.Summary, 500)
	if inputTruncated && deck.Summary != "" {
		deck.Summary += "（源材料较长，已按核心内容生成）"
	}
	deck.Keywords = normalizeStrings(deck.Keywords, 8, 24)
	if len(deck.Slides) > maxSlides {
		deck.Slides = deck.Slides[:maxSlides]
	}
	for index := range deck.Slides {
		slide := &deck.Slides[index]
		slide.ID = fmt.Sprintf("s%d", index+1)
		slide.Type = normalizeSlideType(slide.Type, index, len(deck.Slides), len(slide.Bullets), len(slide.Items))
		slide.Title = clipText(fallback(slide.Title, fmt.Sprintf("第 %d 页", index+1)), 80)
		slide.Subtitle = clipText(slide.Subtitle, 180)
		slide.Bullets = normalizeStrings(slide.Bullets, 6, 150)
		if len(slide.Items) > 6 {
			slide.Items = slide.Items[:6]
		}
		for itemIndex := range slide.Items {
			item := &slide.Items[itemIndex]
			item.Title = clipText(item.Title, 48)
			item.Description = clipText(item.Description, 150)
			item.Value = clipText(item.Value, 32)
		}
		slide.SpeakerNotes = clipText(slide.SpeakerNotes, 600)
	}
}

func normalizeTheme(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "minimal", "minimal_gray", "商务简约":
		return "minimal"
	case "tech", "科技":
		return "tech"
	case "warm", "暖色":
		return "warm"
	case "dark", "深色":
		return "dark"
	case "fresh", "清新":
		return "fresh"
	case "ocean", "海洋":
		return "ocean"
	case "sunset", "日落":
		return "sunset"
	case "violet", "极光紫":
		return "violet"
	case "editorial", "杂志":
		return "editorial"
	default:
		return "business_blue"
	}
}

func normalizeSlideType(value string, index, total, bulletCount, itemCount int) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "cover", "agenda", "section", "content", "cards", "metrics", "timeline", "quote", "closing":
		return strings.ToLower(strings.TrimSpace(value))
	}
	if index == 0 {
		return "cover"
	}
	if index == total-1 && total > 1 {
		return "closing"
	}
	if itemCount >= 2 {
		return "cards"
	}
	if bulletCount > 0 {
		return "content"
	}
	return "section"
}

func normalizeExtractedText(input string) string {
	input = strings.ReplaceAll(input, "\r\n", "\n")
	input = strings.ReplaceAll(input, "\r", "\n")
	lines := strings.Split(input, "\n")
	result := make([]string, 0, len(lines))
	blank := false
	for _, raw := range lines {
		line := strings.TrimSpace(raw)
		if pageMarkerPattern.MatchString(line) {
			continue
		}
		if line == "" {
			if !blank && len(result) > 0 {
				result = append(result, "")
			}
			blank = true
			continue
		}
		blank = false
		result = append(result, line)
	}
	return strings.TrimSpace(strings.Join(result, "\n"))
}

func normalizeStrings(values []string, limit, runeLimit int) []string {
	result := make([]string, 0, limit)
	seen := make(map[string]struct{}, limit)
	for _, value := range values {
		value = clipText(strings.TrimSpace(value), runeLimit)
		if value == "" {
			continue
		}
		if _, exists := seen[value]; exists {
			continue
		}
		seen[value] = struct{}{}
		result = append(result, value)
		if len(result) >= limit {
			break
		}
	}
	return result
}

func stripJSONFence(raw string) string {
	raw = strings.TrimSpace(raw)
	raw = strings.TrimPrefix(raw, "```json")
	raw = strings.TrimPrefix(raw, "```JSON")
	raw = strings.TrimPrefix(raw, "```")
	raw = strings.TrimSuffix(raw, "```")
	start := strings.Index(raw, "{")
	end := strings.LastIndex(raw, "}")
	if start >= 0 && end > start {
		raw = raw[start : end+1]
	}
	return strings.TrimSpace(raw)
}

func clipText(value string, limit int) string {
	value = strings.TrimSpace(value)
	if utf8.RuneCountInString(value) <= limit {
		return value
	}
	return truncateRunes(value, limit)
}

func truncateRunes(value string, limit int) string {
	if limit <= 0 || utf8.RuneCountInString(value) <= limit {
		return value
	}
	runes := []rune(value)
	return strings.TrimSpace(string(runes[:limit]))
}

func fallback(value, fallbackValue string) string {
	if strings.TrimSpace(value) != "" {
		return value
	}
	return fallbackValue
}

func titleFromFileName(name string) string {
	base := filepath.Base(strings.TrimSpace(name))
	title := strings.TrimSuffix(base, filepath.Ext(base))
	if title == "" {
		return defaultTitle
	}
	return title
}

func isImageExtension(ext string) bool {
	switch strings.ToLower(ext) {
	case ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif":
		return true
	default:
		return false
	}
}
