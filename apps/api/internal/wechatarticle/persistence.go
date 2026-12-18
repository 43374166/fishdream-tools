package wechatarticle

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	stdhtml "html"
	"log/slog"
	"strings"
	"unicode"
	"unicode/utf8"

	xhtml "golang.org/x/net/html"
	"golang.org/x/net/html/atom"
	"gorm.io/gorm"
)

var ErrNotFound = errors.New("记录不存在或已被删除")

const (
	maxThemeConfigBytes = 512
	maxThemeRadius      = 16
	defaultThemeRadius  = 12
)

type themeConfig struct {
	Primary string `json:"primary"`
	Accent  string `json:"accent"`
	Page    string `json:"page"`
	Text    string `json:"text"`
	Radius  int    `json:"radius"`
}

type themeConfigInput struct {
	Primary string `json:"primary"`
	Accent  string `json:"accent"`
	Page    string `json:"page"`
	Text    string `json:"text"`
	Radius  *int   `json:"radius"`
}

var defaultThemeConfig = themeConfig{
	Primary: "#b8622a",
	Accent:  "#b8622a",
	Page:    "#fbf8f4",
	Text:    "#2a2320",
	Radius:  defaultThemeRadius,
}

func normalizeTone(value string) string {
	tone := strings.ToLower(strings.TrimSpace(value))
	switch tone {
	case "professional", "friendly", "story", "concise":
		return tone
	default:
		return DefaultTone
	}
}

func normalizeSaveDraft(req SaveDraftRequest) (SaveDraftRequest, error) {
	if !utf8.ValidString(req.HTML) {
		return SaveDraftRequest{}, fmt.Errorf("%w: 草稿内容不是有效的 UTF-8 文本", ErrInvalidInput)
	}
	if len(req.HTML) > MaxHTMLBytes {
		return SaveDraftRequest{}, fmt.Errorf("%w: 草稿正文过大，请精简内容后再保存", ErrInvalidInput)
	}
	themeConfig, err := normalizeThemeConfig(req.ThemeConfig)
	if err != nil {
		return SaveDraftRequest{}, err
	}
	return SaveDraftRequest{
		Title:       cleanText(req.Title, 160),
		HTML:        strings.TrimSpace(req.HTML),
		Theme:       normalizeTheme(req.Theme),
		ThemeConfig: themeConfig,
		Topic:       cleanText(req.Topic, 200),
		Outline:     cleanText(req.Outline, 6000),
		Tone:        normalizeTone(req.Tone),
	}, nil
}

func normalizeThemeConfig(raw string) (string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return "", nil
	}
	if len(raw) > maxThemeConfigBytes {
		return "", fmt.Errorf("%w: 主题配色配置过长", ErrInvalidInput)
	}
	var parsed themeConfigInput
	if err := json.Unmarshal([]byte(raw), &parsed); err != nil {
		return "", fmt.Errorf("%w: 主题配色配置格式错误", ErrInvalidInput)
	}
	radius := defaultThemeRadius
	if parsed.Radius != nil {
		radius = *parsed.Radius
		if radius < 0 {
			radius = 0
		} else if radius > maxThemeRadius {
			radius = maxThemeRadius
		}
	}
	normalized := themeConfig{
		Primary: normalizeThemeHex(parsed.Primary, defaultThemeConfig.Primary),
		Accent:  normalizeThemeHex(parsed.Accent, defaultThemeConfig.Accent),
		Page:    normalizeThemeHex(parsed.Page, defaultThemeConfig.Page),
		Text:    normalizeThemeHex(parsed.Text, defaultThemeConfig.Text),
		Radius:  radius,
	}
	payload, err := json.Marshal(normalized)
	if err != nil {
		return "", fmt.Errorf("%w: 主题配色配置无法保存", ErrInvalidInput)
	}
	return string(payload), nil
}

func normalizeThemeHex(value, fallback string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	if len(value) == 4 && value[0] == '#' {
		value = fmt.Sprintf("#%c%c%c%c%c%c", value[1], value[1], value[2], value[2], value[3], value[3])
	}
	if len(value) != 7 || value[0] != '#' {
		return fallback
	}
	for _, r := range value[1:] {
		if (r < '0' || r > '9') && (r < 'a' || r > 'f') {
			return fallback
		}
	}
	return value
}

func (s *Service) ListDrafts(
	ctx context.Context,
	userID int,
	limit int,
) ([]DraftSummary, error) {
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	limit = clampLimit(limit, 40, 100)
	var rows []Draft
	if err := s.db.WithContext(ctx).
		Select(
			"draft_id", "title", "theme", "theme_config", "topic", "tone",
			"word_count", "created_at", "updated_at",
		).
		Where("user_id = ?", userID).
		Order("updated_at DESC, id DESC").
		Limit(limit).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	items := make([]DraftSummary, 0, len(rows))
	for _, row := range rows {
		items = append(items, draftSummaryFromModel(row))
	}
	return items, nil
}

func (s *Service) GetDraft(
	ctx context.Context,
	userID int,
	draftID string,
) (*DraftDetail, error) {
	if err := validateRecordID(draftID); err != nil {
		return nil, err
	}
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	var row Draft
	err := s.db.WithContext(ctx).
		Where("draft_id = ? AND user_id = ?", draftID, userID).
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	detail := draftDetailFromModel(row)
	return &detail, nil
}

func (s *Service) CreateDraft(
	ctx context.Context,
	userID int,
	req SaveDraftRequest,
) (*DraftDetail, error) {
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	normalized, err := normalizeSaveDraft(req)
	if err != nil {
		return nil, err
	}
	draftID, err := randomRecordID("wad_")
	if err != nil {
		return nil, err
	}
	now := s.now().Format(timeLayout)
	row := &Draft{
		DraftID:     draftID,
		UserID:      userID,
		Title:       normalized.Title,
		HTML:        normalized.HTML,
		Theme:       normalized.Theme,
		ThemeConfig: normalized.ThemeConfig,
		Topic:       normalized.Topic,
		Outline:     normalized.Outline,
		Tone:        normalized.Tone,
		WordCount:   countHTMLWords(normalized.HTML),
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if err := s.db.WithContext(ctx).Create(row).Error; err != nil {
		return nil, fmt.Errorf("保存草稿失败: %w", err)
	}
	detail := draftDetailFromModel(*row)
	return &detail, nil
}

func (s *Service) UpdateDraft(
	ctx context.Context,
	userID int,
	draftID string,
	req SaveDraftRequest,
) (*DraftDetail, error) {
	if err := validateRecordID(draftID); err != nil {
		return nil, err
	}
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	normalized, err := normalizeSaveDraft(req)
	if err != nil {
		return nil, err
	}
	var row Draft
	err = s.db.WithContext(ctx).
		Where("draft_id = ? AND user_id = ?", draftID, userID).
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	row.Title = normalized.Title
	row.HTML = normalized.HTML
	row.Theme = normalized.Theme
	row.ThemeConfig = normalized.ThemeConfig
	row.Topic = normalized.Topic
	row.Outline = normalized.Outline
	row.Tone = normalized.Tone
	row.WordCount = countHTMLWords(normalized.HTML)
	row.UpdatedAt = s.now().Format(timeLayout)
	if err := s.db.WithContext(ctx).Save(&row).Error; err != nil {
		return nil, fmt.Errorf("更新草稿失败: %w", err)
	}
	detail := draftDetailFromModel(row)
	return &detail, nil
}

func (s *Service) DeleteDraft(
	ctx context.Context,
	userID int,
	draftID string,
) error {
	if err := validateRecordID(draftID); err != nil {
		return err
	}
	if s.db == nil {
		return errors.New("数据库未初始化")
	}
	result := s.db.WithContext(ctx).
		Where("draft_id = ? AND user_id = ?", draftID, userID).
		Delete(&Draft{})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Service) ListGenerations(
	ctx context.Context,
	userID int,
	limit int,
) ([]GenerationSummary, error) {
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	limit = clampLimit(limit, 50, 100)
	var rows []Generation
	if err := s.db.WithContext(ctx).
		Select(
			"generation_id", "title", "topic", "tone", "theme",
			"model", "mock", "cached", "word_count", "created_at",
		).
		Where("user_id = ?", userID).
		Order("created_at DESC, id DESC").
		Limit(limit).
		Find(&rows).Error; err != nil {
		return nil, err
	}
	items := make([]GenerationSummary, 0, len(rows))
	for _, row := range rows {
		items = append(items, generationSummaryFromModel(row))
	}
	return items, nil
}

func (s *Service) GetGeneration(
	ctx context.Context,
	userID int,
	generationID string,
) (*GenerationDetail, error) {
	if err := validateRecordID(generationID); err != nil {
		return nil, err
	}
	if s.db == nil {
		return nil, errors.New("数据库未初始化")
	}
	var row Generation
	err := s.db.WithContext(ctx).
		Where("generation_id = ? AND user_id = ?", generationID, userID).
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	var blocks []Block
	if err := json.Unmarshal([]byte(row.BlocksJSON), &blocks); err != nil {
		return nil, fmt.Errorf("解析生成记录失败: %w", err)
	}
	detail := GenerationDetail{
		GenerationSummary: generationSummaryFromModel(row),
		Outline:           row.Outline,
		Blocks:            blocks,
	}
	return &detail, nil
}

func (s *Service) DeleteGeneration(
	ctx context.Context,
	userID int,
	generationID string,
) error {
	if err := validateRecordID(generationID); err != nil {
		return err
	}
	if s.db == nil {
		return errors.New("数据库未初始化")
	}
	result := s.db.WithContext(ctx).
		Where("generation_id = ? AND user_id = ?", generationID, userID).
		Delete(&Generation{})
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Service) recordGeneration(
	ctx context.Context,
	userID int,
	req normalizedGenerateRequest,
	response *GenerateResponse,
) {
	if s.db == nil || response == nil {
		return
	}
	generationID, err := randomRecordID("wag_")
	if err != nil {
		slog.Warn("生成记录编号创建失败", "err", err)
		return
	}
	blocksJSON, err := json.Marshal(response.Blocks)
	if err != nil {
		slog.Warn("生成记录正文序列化失败", "err", err)
		return
	}
	row := &Generation{
		GenerationID: generationID,
		UserID:       userID,
		Title:        response.Title,
		Topic:        req.Topic,
		Outline:      req.Outline,
		Tone:         req.Tone,
		Theme:        response.Theme,
		BlocksJSON:   string(blocksJSON),
		Model:        response.Usage.Model,
		Mock:         response.Mock,
		Cached:       response.Cached,
		WordCount:    countBlocksWords(response.Blocks),
		CreatedAt:    s.now().Format(timeLayout),
	}
	if err := s.db.WithContext(ctx).Create(row).Error; err != nil {
		slog.Warn("AI 生成记录保存失败", "err", err)
		return
	}
	response.GenerationID = generationID
	s.pruneGenerations(ctx, userID, 50)
}

func (s *Service) pruneGenerations(
	ctx context.Context,
	userID int,
	keep int,
) {
	var ids []uint
	if err := s.db.WithContext(ctx).
		Model(&Generation{}).
		Where("user_id = ?", userID).
		Order("id DESC").
		Offset(keep).
		Limit(200).
		Pluck("id", &ids).Error; err != nil || len(ids) == 0 {
		return
	}
	_ = s.db.WithContext(ctx).
		Where("id IN ?", ids).
		Delete(&Generation{}).Error
}

func draftSummaryFromModel(row Draft) DraftSummary {
	return DraftSummary{
		DraftID:     row.DraftID,
		Title:       row.Title,
		Theme:       row.Theme,
		ThemeConfig: row.ThemeConfig,
		Topic:       row.Topic,
		Tone:        row.Tone,
		WordCount:   row.WordCount,
		CreatedAt:   row.CreatedAt,
		UpdatedAt:   row.UpdatedAt,
	}
}

func draftDetailFromModel(row Draft) DraftDetail {
	return DraftDetail{
		DraftSummary: draftSummaryFromModel(row),
		HTML:         row.HTML,
		Outline:      row.Outline,
	}
}

func generationSummaryFromModel(row Generation) GenerationSummary {
	return GenerationSummary{
		GenerationID: row.GenerationID,
		Title:        row.Title,
		Topic:        row.Topic,
		Tone:         row.Tone,
		Theme:        row.Theme,
		Model:        row.Model,
		Mock:         row.Mock,
		Cached:       row.Cached,
		WordCount:    row.WordCount,
		CreatedAt:    row.CreatedAt,
	}
}

func randomRecordID(prefix string) (string, error) {
	buffer := make([]byte, 12)
	if _, err := rand.Read(buffer); err != nil {
		return "", errors.New("生成记录编号失败")
	}
	return prefix + hex.EncodeToString(buffer), nil
}

func validateRecordID(value string) error {
	value = strings.TrimSpace(value)
	if len(value) < 3 || len(value) > 64 {
		return fmt.Errorf("%w: 记录编号不正确", ErrInvalidInput)
	}
	for _, r := range value {
		if (r >= 'a' && r <= 'z') ||
			(r >= 'A' && r <= 'Z') ||
			(r >= '0' && r <= '9') ||
			r == '_' || r == '-' {
			continue
		}
		return fmt.Errorf("%w: 记录编号包含非法字符", ErrInvalidInput)
	}
	return nil
}

func clampLimit(value, fallback, max int) int {
	if value <= 0 {
		return fallback
	}
	if value > max {
		return max
	}
	return value
}

func countBlocksWords(blocks []Block) int {
	var builder strings.Builder
	for _, block := range blocks {
		builder.WriteString(block.Text)
		builder.WriteString(block.Caption)
		for _, item := range block.Items {
			builder.WriteString(item)
		}
	}
	return countVisibleRunes(builder.String())
}

func countHTMLWords(rawHTML string) int {
	if strings.TrimSpace(rawHTML) == "" {
		return 0
	}
	contextNode := &xhtml.Node{
		Type:     xhtml.ElementNode,
		Data:     "section",
		DataAtom: atom.Section,
	}
	nodes, err := xhtml.ParseFragment(strings.NewReader(rawHTML), contextNode)
	if err != nil {
		return countVisibleRunes(stdhtml.UnescapeString(rawHTML))
	}
	var builder strings.Builder
	var walk func(node *xhtml.Node)
	walk = func(node *xhtml.Node) {
		if node.Type == xhtml.TextNode {
			builder.WriteString(node.Data)
		}
		for child := node.FirstChild; child != nil; child = child.NextSibling {
			walk(child)
		}
	}
	for _, node := range nodes {
		walk(node)
	}
	return countVisibleRunes(builder.String())
}

func countVisibleRunes(value string) int {
	count := 0
	for _, r := range value {
		if unicode.IsSpace(r) || r == '\u200b' || r == '\ufeff' {
			continue
		}
		count++
	}
	return count
}
