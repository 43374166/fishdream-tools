package contract

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"gorm.io/gorm"

	"FishDreamGo/internal/ai"
	"FishDreamGo/internal/file"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/reusecache"
)

const (
	timeLayout       = "2006-01-02 15:04:05"
	maxContentRunes  = 500000
	maxRequestRunes  = 12000
	draftDisclaimer  = "AI 起草内容仅用于辅助整理，不构成正式法律意见。签署前请核对主体、标的、金额、期限等关键信息，并由专业人员复核。"
	defaultType      = "通用合同"
	defaultDraftName = "未命名合同"
)

var (
	ErrNotFound        = errors.New("合同不存在")
	ErrInvalidInput    = errors.New("参数不合法")
	ErrVersionConflict = errors.New("合同已在其他窗口更新，请刷新后重试")
	ErrOCRRequired     = errors.New("该文件没有可直接提取的文字，请先完成 OCR 识别")

	importHeadingPattern = regexp.MustCompile(`^(第[一二三四五六七八九十百千万零〇0-9]+[编章节条款]|附件[一二三四五六七八九十百千万零〇0-9]*|[一二三四五六七八九十百千万零〇]+、|#{1,6}\s)`)
	importItemPattern    = regexp.MustCompile(`^([0-9]+(\.[0-9]+)+|[0-9]+[.、．]|[（(][0-9一二三四五六七八九十]+[）)])`)
	importFieldPattern   = regexp.MustCompile(`^(甲方|乙方|丙方|丁方|名称|地址|住所|联系人|联系电话|电话|传真|邮箱|统一社会信用代码|法定代表人|授权代表|开户行|银行账号|账号|日期|签订日期|签署日期|签订地点)[：:]`)
	importTitlePattern   = regexp.MustCompile(`^.{1,30}(合同|协议)$`)
	importSignPattern    = regexp.MustCompile(`(盖章|签字|授权代表|法定代表人|日期)[：:]?$`)
	importPagePattern    = regexp.MustCompile(`(?i)^(#{1,6}\s*)?(第\s*[0-9一二三四五六七八九十]+\s*页(\s*共\s*[0-9一二三四五六七八九十]+\s*页)?|page\s*[0-9]+(\s*(of|/)\s*[0-9]+)?|[0-9]+\s*/\s*[0-9]+)$`)
	importMarkerOnly     = regexp.MustCompile(`^([0-9]+[.．、]|[（(][0-9一二三四五六七八九十]+[）)]|[一二三四五六七八九十百]+、|[•●▪]\s*)$`)
	importArticleOnly    = regexp.MustCompile(`^第[一二三四五六七八九十百千万零〇0-9]+[编章节条款]\s*$`)
)

type Service struct {
	repo      *Repository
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
		repo:      NewRepository(db),
		db:        db,
		extractor: ai.NewDocumentExtractor(upload),
		settings:  ai.NewSettingsService(db, aiConfig, secret),
		cache:     reusecache.New(db),
	}
}

func (s *Service) List(
	ctx context.Context,
	userID int,
	pageNum int,
	pageSize int,
	status string,
	keyword string,
) ([]ContractListItem, int64, error) {
	if pageNum < 1 {
		pageNum = 1
	}
	offset := (pageNum - 1) * pageSize
	if offset < 0 {
		offset = 0
	}
	return s.repo.List(ctx, userID, normalizeStatus(status, true), strings.TrimSpace(keyword), offset, pageSize)
}

func (s *Service) Stats(ctx context.Context, userID int) (Stats, error) {
	return s.repo.Stats(ctx, userID)
}

func (s *Service) Get(ctx context.Context, userID int, id uint) (*Contract, error) {
	item, err := s.repo.Find(ctx, userID, id)
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, ErrNotFound
	}
	return item, err
}

func (s *Service) Create(ctx context.Context, userID int, req SaveRequest) (*Contract, error) {
	now := time.Now().Format(timeLayout)
	sourceType := SourceManual
	if strings.EqualFold(strings.TrimSpace(req.SourceType), SourceAI) {
		sourceType = SourceAI
	}
	item := &Contract{
		UserID:       userID,
		Title:        normalizeTitle(req.Title),
		ContractType: normalizeType(req.ContractType),
		Status:       normalizeStatus(req.Status, false),
		SourceType:   sourceType,
		Content:      normalizeContent(req.Content),
		Revision:     1,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	if err := validateContent(item.Content); err != nil {
		return nil, err
	}
	fillDerivedFields(item)
	if err := s.repo.Create(ctx, item); err != nil {
		return nil, err
	}
	return item, nil
}

func (s *Service) Update(ctx context.Context, userID int, id uint, req SaveRequest) (*Contract, error) {
	item, err := s.Get(ctx, userID, id)
	if err != nil {
		return nil, err
	}
	if req.Revision > 0 && req.Revision != item.Revision {
		return nil, ErrVersionConflict
	}

	content := normalizeContent(req.Content)
	if err := validateContent(content); err != nil {
		return nil, err
	}
	item.Title = normalizeTitle(req.Title)
	item.ContractType = normalizeType(req.ContractType)
	item.Status = normalizeStatus(req.Status, false)
	item.Content = content
	item.Revision++
	item.UpdatedAt = time.Now().Format(timeLayout)
	fillDerivedFields(item)
	if err := s.repo.Save(ctx, item); err != nil {
		return nil, err
	}
	return item, nil
}

func (s *Service) Delete(ctx context.Context, userID int, id uint) error {
	affected, err := s.repo.Delete(ctx, userID, id)
	if err != nil {
		return err
	}
	if affected == 0 {
		return ErrNotFound
	}
	return nil
}

func (s *Service) NormalizeFormatting(ctx context.Context, userID int, id uint) (*Contract, error) {
	item, err := s.Get(ctx, userID, id)
	if err != nil {
		return nil, err
	}
	if item.SourceType != SourceImport {
		return nil, fmt.Errorf("%w: 仅文件导入的合同支持自动整理换行", ErrInvalidInput)
	}
	cleaned := normalizeImportedContent(item.Content)
	if cleaned == item.Content {
		return item, nil
	}
	if err := validateContent(cleaned); err != nil {
		return nil, err
	}
	item.Content = cleaned
	item.Revision++
	item.UpdatedAt = time.Now().Format(timeLayout)
	fillDerivedFields(item)
	if err := s.repo.Save(ctx, item); err != nil {
		return nil, err
	}
	return item, nil
}

func (s *Service) Import(
	ctx context.Context,
	userID int,
	req ImportRequest,
) (*Contract, error) {
	var sourceFile file.FileInfo
	if err := s.db.WithContext(ctx).
		Where("id = ? AND owner_id = ? AND is_deleted = 0", req.FileID, userID).
		First(&sourceFile).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, errors.New("原文件不存在或无权访问")
		}
		return nil, err
	}

	var existing Contract
	err := s.db.WithContext(ctx).
		Where("user_id = ? AND source_type = ? AND file_id = ?", userID, SourceImport, sourceFile.ID).
		Order("updated_at DESC, id DESC").
		First(&existing).Error
	if err == nil {
		existing.Reused = true
		return &existing, nil
	}
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, err
	}

	text := normalizeImportedContent(req.ExtractedText)
	if text == "" {
		ext := strings.ToLower(filepath.Ext(sourceFile.FileName))
		if ext == "" {
			ext = strings.ToLower(sourceFile.Ext)
		}
		if isImageExtension(ext) {
			return nil, ErrOCRRequired
		}
		extracted, err := s.extractor.Extract(ctx, &sourceFile)
		if err != nil {
			if errors.Is(err, ai.ErrScannedDocument) {
				return nil, ErrOCRRequired
			}
			if errors.Is(err, ai.ErrUnsupportedDocument) {
				return nil, err
			}
			return nil, fmt.Errorf("解析合同文件失败: %w", err)
		}
		text = normalizeImportedContent(extracted.Text)
	}
	if utf8.RuneCountInString(text) < 20 {
		return nil, fmt.Errorf("%w: 合同文字过少，请上传更清晰的文件", ErrOCRRequired)
	}
	if err := validateContent(text); err != nil {
		return nil, err
	}

	title := strings.TrimSpace(req.Title)
	if title == "" {
		title = titleFromFileName(sourceFile.FileName)
	}
	now := time.Now().Format(timeLayout)
	item := &Contract{
		UserID:       userID,
		Title:        normalizeTitle(title),
		ContractType: normalizeType(req.ContractType),
		Status:       StatusDraft,
		SourceType:   SourceImport,
		Content:      text,
		FileID:       sourceFile.ID,
		FileName:     sourceFile.FileName,
		FileURL:      sourceFile.URL,
		Revision:     1,
		CreatedAt:    now,
		UpdatedAt:    now,
	}
	fillDerivedFields(item)
	if err := s.repo.Create(ctx, item); err != nil {
		return nil, err
	}
	return item, nil
}

func (s *Service) GenerateDraft(
	ctx context.Context,
	userID int,
	req AIDraftRequest,
) (*AIDraftResponse, error) {
	if err := membership.NewService(s.db).Require(ctx, userID, membership.FeatureContractDraft); err != nil {
		return nil, err
	}
	typeName := normalizeType(req.ContractType)
	requirements := strings.TrimSpace(req.Requirements)
	req.Title = strings.TrimSpace(req.Title)
	req.ContractType = typeName
	req.PartyA = strings.TrimSpace(req.PartyA)
	req.PartyB = strings.TrimSpace(req.PartyB)
	req.Amount = strings.TrimSpace(req.Amount)
	req.Term = strings.TrimSpace(req.Term)
	req.PaymentTerms = strings.TrimSpace(req.PaymentTerms)
	req.Requirements = requirements
	req.Language = strings.TrimSpace(req.Language)
	if req.Language == "" {
		req.Language = "简体中文"
	}
	if utf8.RuneCountInString(requirements) > maxRequestRunes {
		return nil, fmt.Errorf("%w: 起草要求不能超过 %d 个字符", ErrInvalidInput, maxRequestRunes)
	}
	if requirements == "" &&
		strings.TrimSpace(req.PartyA) == "" &&
		strings.TrimSpace(req.PartyB) == "" &&
		strings.TrimSpace(req.Amount) == "" {
		return nil, fmt.Errorf("%w: 请至少填写合同主体、金额或具体起草要求中的一项", ErrInvalidInput)
	}

	cacheKey := reusecache.HashKey("contract-ai-draft-v1", req)
	var cached AIDraftResponse
	if hit, err := s.cache.Get(ctx, userID, "contract_ai_draft", cacheKey, &cached); err != nil {
		return nil, err
	} else if hit {
		cached.Cached = true
		return &cached, nil
	}

	effective, err := s.settings.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	client := ai.NewDeepSeekClient(effective.Config)
	if !client.Enabled() {
		return nil, ai.ErrProviderNotConfigured
	}

	systemPrompt := effective.ContractDraftPrompt
	userPrompt := buildDraftPrompt(req, typeName, requirements)
	if utf8.RuneCountInString(userPrompt) > effective.Config.MaxInputChars {
		return nil, fmt.Errorf("%w: 起草信息超过模型输入长度上限", ErrInvalidInput)
	}
	raw, usage, err := client.ChatJSON(ctx, systemPrompt, userPrompt, 8192)
	if err != nil {
		return nil, err
	}

	var wire struct {
		Title        string   `json:"title"`
		Content      string   `json:"content"`
		ContractText string   `json:"contractText"`
		Highlights   []string `json:"highlights"`
		Disclaimer   string   `json:"disclaimer"`
	}
	if err := json.Unmarshal([]byte(stripJSONFence(raw)), &wire); err != nil {
		return nil, errors.New("模型返回的合同格式无效，请重试")
	}
	content := normalizeContent(wire.Content)
	if content == "" {
		content = normalizeContent(wire.ContractText)
	}
	if utf8.RuneCountInString(content) < 20 {
		return nil, errors.New("模型未返回有效的合同正文，请补充信息后重试")
	}
	if err := validateContent(content); err != nil {
		return nil, err
	}

	title := strings.TrimSpace(wire.Title)
	if title == "" {
		title = strings.TrimSpace(req.Title)
	}
	if title == "" {
		title = typeName
		if !strings.Contains(title, "合同") && !strings.Contains(title, "协议") {
			title += "合同"
		}
	}
	highlights := make([]string, 0, len(wire.Highlights))
	for _, item := range wire.Highlights {
		item = strings.TrimSpace(item)
		if item != "" {
			highlights = append(highlights, item)
		}
		if len(highlights) >= 8 {
			break
		}
	}
	response := &AIDraftResponse{
		Title:      normalizeTitle(title),
		Content:    content,
		Highlights: highlights,
		Disclaimer: fallbackText(wire.Disclaimer, draftDisclaimer),
		Usage: AIUsage{
			PromptTokens:     usage.PromptTokens,
			CompletionTokens: usage.CompletionTokens,
			Model:            client.Model(),
		},
	}
	_ = s.cache.Put(ctx, userID, "contract_ai_draft", cacheKey, response, reusecache.Metadata{
		Model:            response.Usage.Model,
		PromptTokens:     response.Usage.PromptTokens,
		CompletionTokens: response.Usage.CompletionTokens,
	})
	return response, nil
}

func buildDraftPrompt(req AIDraftRequest, typeName, requirements string) string {
	if strings.TrimSpace(req.Language) == "" {
		req.Language = "简体中文"
	}
	return fmt.Sprintf(`请起草一份%s，使用%s。

合同名称：%s
甲方：%s
乙方：%s
合同金额：%s
合同期限：%s
付款安排：%s
特别要求：%s

正文应包含标题和完整条款。用户未提供的信息只能留空或使用“____”，不得自行补造。
只输出合法 JSON 对象：
{
  "title": "合同标题",
  "content": "完整合同正文，使用换行分隔条款",
  "highlights": ["起草时重点关注的事项"],
  "disclaimer": "风险提示"
}`,
		typeName,
		fallbackText(strings.TrimSpace(req.Language), "简体中文"),
		fallbackText(strings.TrimSpace(req.Title), "由你拟定"),
		fallbackText(strings.TrimSpace(req.PartyA), "____"),
		fallbackText(strings.TrimSpace(req.PartyB), "____"),
		fallbackText(strings.TrimSpace(req.Amount), "____"),
		fallbackText(strings.TrimSpace(req.Term), "____"),
		fallbackText(strings.TrimSpace(req.PaymentTerms), "____"),
		fallbackText(requirements, "按交易目的安排合理的权利义务和风险控制条款"),
	)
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

func normalizeContent(input string) string {
	input = strings.ReplaceAll(input, "\r\n", "\n")
	input = strings.ReplaceAll(input, "\r", "\n")
	lines := strings.Split(input, "\n")
	result := make([]string, 0, len(lines))
	blank := false
	for _, line := range lines {
		line = strings.TrimRight(strings.TrimSpace(line), " \t")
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

// normalizeImportedContent removes visual line wrapping introduced by DOCX/PDF
// extraction while preserving contract structure. A wrapped paragraph is joined
// back into one line; headings, numbered clauses, party fields and signatures
// remain standalone.
func normalizeImportedContent(input string) string {
	normalized := collapseImportedStructuralFragments(input)
	if normalized == "" {
		return ""
	}
	lines := strings.Split(normalized, "\n")
	result := make([]string, 0, len(lines))
	paragraph := make([]string, 0, 8)

	flushParagraph := func() {
		if len(paragraph) == 0 {
			return
		}
		result = append(result, joinImportedFragments(paragraph))
		paragraph = paragraph[:0]
	}

	for _, raw := range lines {
		line := strings.TrimSpace(raw)
		if line == "" {
			flushParagraph()
			if len(result) > 0 && result[len(result)-1] != "" {
				result = append(result, "")
			}
			continue
		}
		if importPagePattern.MatchString(line) {
			continue
		}
		if isImportedHeading(line) {
			flushParagraph()
			if len(result) > 0 && result[len(result)-1] != "" {
				result = append(result, "")
			}
			result = append(result, line, "")
			continue
		}
		if isImportedParagraphStart(line) {
			flushParagraph()
			paragraph = append(paragraph, line)
			continue
		}
		paragraph = append(paragraph, line)
	}
	flushParagraph()
	return normalizeContent(strings.Join(result, "\n"))
}

// collapseImportedStructuralFragments repairs PDFs that render a list marker or
// clause number as a separate text box. The marker is joined with the following
// content across blank lines; a bare "第X条" is joined with its short title.
func collapseImportedStructuralFragments(input string) string {
	input = strings.ReplaceAll(input, "\r\n", "\n")
	input = strings.ReplaceAll(input, "\r", "\n")
	raw := strings.Split(input, "\n")
	result := make([]string, 0, len(raw))

	for index := 0; index < len(raw); index++ {
		line := strings.TrimSpace(raw[index])
		if line == "" {
			result = append(result, "")
			continue
		}
		if importMarkerOnly.MatchString(line) {
			next := nextImportedContentLine(raw, index+1)
			if next >= 0 &&
				!importMarkerOnly.MatchString(strings.TrimSpace(raw[next])) &&
				!importArticleOnly.MatchString(strings.TrimSpace(raw[next])) {
				result = append(result, strings.TrimSpace(line+" "+raw[next]))
				index = next
				continue
			}
		}
		if importArticleOnly.MatchString(line) {
			next := nextImportedContentLine(raw, index+1)
			if next >= 0 && isImportedShortHeading(raw[next]) {
				result = append(result, strings.TrimSpace(line+" "+raw[next]))
				index = next
				continue
			}
		}
		result = append(result, line)
	}
	return normalizeContent(strings.Join(result, "\n"))
}

func nextImportedContentLine(lines []string, start int) int {
	for index := start; index < len(lines); index++ {
		line := strings.TrimSpace(lines[index])
		if line == "" || importPagePattern.MatchString(line) {
			continue
		}
		return index
	}
	return -1
}

func isImportedShortHeading(line string) bool {
	line = strings.TrimSpace(line)
	if line == "" || utf8.RuneCountInString(line) > 24 {
		return false
	}
	if strings.ContainsAny(line, "。；;！？!?：:") ||
		importArticleOnly.MatchString(line) ||
		importMarkerOnly.MatchString(line) ||
		importFieldPattern.MatchString(line) {
		return false
	}
	return true
}

func isImportedHeading(line string) bool {
	if strings.ContainsAny(line, "。；;！？!?") {
		return false
	}
	return importHeadingPattern.MatchString(line) ||
		(importTitlePattern.MatchString(line) && !strings.ContainsAny(line, "。；;：:"))
}

func isImportedParagraphStart(line string) bool {
	return importItemPattern.MatchString(line) ||
		importFieldPattern.MatchString(line) ||
		importSignPattern.MatchString(line) ||
		strings.HasPrefix(strings.TrimSpace(line), "---")
}

func joinImportedFragments(parts []string) string {
	var builder strings.Builder
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		if builder.Len() == 0 {
			builder.WriteString(part)
			continue
		}
		current := builder.String()
		last := rune(0)
		for _, char := range current {
			last = char
		}
		first := rune(0)
		for _, char := range part {
			first = char
			break
		}
		if last == '-' {
			builder.Reset()
			builder.WriteString(strings.TrimSuffix(current, "-"))
			builder.WriteString(part)
		} else if (unicode.IsLetter(last) || unicode.IsDigit(last)) &&
			(last < utf8.RuneSelf) &&
			(unicode.IsLetter(first) || unicode.IsDigit(first)) &&
			(first < utf8.RuneSelf) {
			builder.WriteByte(' ')
			builder.WriteString(part)
		} else {
			builder.WriteString(part)
		}
	}
	return builder.String()
}

func validateContent(content string) error {
	if utf8.RuneCountInString(content) > maxContentRunes {
		return fmt.Errorf("%w: 合同正文不能超过 %d 个字符", ErrInvalidInput, maxContentRunes)
	}
	return nil
}

func normalizeTitle(title string) string {
	title = strings.TrimSpace(title)
	if title == "" {
		return defaultDraftName
	}
	runes := []rune(title)
	if len(runes) > 120 {
		title = string(runes[:120])
	}
	return title
}

func normalizeType(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return defaultType
	}
	runes := []rune(value)
	if len(runes) > 32 {
		value = string(runes[:32])
	}
	return value
}

func normalizeStatus(value string, allowEmpty bool) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case StatusDraft:
		return StatusDraft
	case StatusPending:
		return StatusPending
	case StatusSigned:
		return StatusSigned
	case StatusArchived:
		return StatusArchived
	default:
		if allowEmpty {
			return ""
		}
		return StatusDraft
	}
}

func fillDerivedFields(item *Contract) {
	item.Preview = previewText(item.Content, 180)
	item.WordCount = countContentRunes(item.Content)
}

func previewText(content string, limit int) string {
	content = strings.Join(strings.Fields(content), " ")
	runes := []rune(content)
	if len(runes) > limit {
		return string(runes[:limit]) + "…"
	}
	return content
}

func countContentRunes(content string) int {
	count := 0
	for _, char := range content {
		if !unicode.IsSpace(char) {
			count++
		}
	}
	return count
}

func titleFromFileName(name string) string {
	base := filepath.Base(strings.TrimSpace(name))
	ext := filepath.Ext(base)
	title := strings.TrimSpace(strings.TrimSuffix(base, ext))
	if title == "" {
		return defaultDraftName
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

func fallbackText(value, fallback string) string {
	if strings.TrimSpace(value) == "" {
		return fallback
	}
	return value
}
