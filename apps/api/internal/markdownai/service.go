package markdownai

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	"gorm.io/gorm"

	"FishDreamGo/internal/ai"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/platform/config"
	"FishDreamGo/internal/reusecache"
)

const (
	ModeGenerate  = "generate"
	ModePolish    = "polish"
	ModeExpand    = "expand"
	ModeShorten   = "shorten"
	ModeStructure = "structure"
	ModeCustom    = "custom"
)

var ErrInvalidInput = errors.New("参数不合法")

type Service struct {
	db         *gorm.DB
	settings   *ai.SettingsService
	membership *membership.Service
	cache      *reusecache.Store
}

func NewService(db *gorm.DB, aiConfig config.AIConfig, secret string) *Service {
	return &Service{
		db:         db,
		settings:   ai.NewSettingsService(db, aiConfig, secret),
		membership: membership.NewService(db),
		cache:      reusecache.New(db),
	}
}

func (s *Service) Assist(ctx context.Context, userID int, req AssistRequest) (*AssistResponse, error) {
	if err := s.membership.Require(ctx, userID, membership.FeatureMarkdownAI); err != nil {
		return nil, err
	}
	mode := normalizeMode(req.Mode)
	target := normalizeTarget(req.Target)
	prompt := strings.TrimSpace(req.Prompt)
	content := strings.TrimSpace(req.Content)
	if mode == ModeGenerate && prompt == "" {
		return nil, fmt.Errorf("%w: 请告诉 AI 你想生成什么内容", ErrInvalidInput)
	}
	if mode != ModeGenerate && content == "" {
		return nil, fmt.Errorf("%w: 请先输入需要处理的 Markdown 内容", ErrInvalidInput)
	}
	if mode == ModeCustom && prompt == "" {
		return nil, fmt.Errorf("%w: 请填写自定义 AI 指令", ErrInvalidInput)
	}
	if utf8.RuneCountInString(prompt) > 6000 {
		return nil, fmt.Errorf("%w: 指令不能超过 6000 个字符", ErrInvalidInput)
	}

	effective, err := s.settings.Runtime(ctx)
	if err != nil {
		return nil, err
	}

	budget := effective.Config.MaxInputChars - 5000
	if budget < 2000 {
		budget = 2000
	}
	truncated := false
	if utf8.RuneCountInString(content) > budget {
		content = truncateRunes(content, budget)
		truncated = true
	}
	cacheKey := reusecache.HashKey("markdown-ai-v1", mode, target, prompt, content)
	var cached AssistResponse
	if hit, err := s.cache.Get(ctx, userID, "markdown_ai", cacheKey, &cached); err != nil {
		return nil, err
	} else if hit {
		cached.Cached = true
		return &cached, nil
	}

	client := ai.NewDeepSeekClient(effective.Config)
	if !client.Enabled() {
		return nil, ai.ErrProviderNotConfigured
	}

	systemPrompt := effective.MarkdownImagePrompt
	if target == "document" {
		systemPrompt = effective.MarkdownDocumentPrompt
	}
	userPrompt := buildUserPrompt(mode, target, prompt, content)
	raw, usage, err := client.ChatJSON(ctx, systemPrompt, userPrompt, 8192)
	if err != nil {
		return nil, err
	}
	var result AssistResponse
	if err := json.Unmarshal([]byte(stripJSONFence(raw)), &result); err != nil {
		return nil, errors.New("AI 返回的 Markdown 格式无效，请重试")
	}
	result.Markdown = cleanMarkdown(result.Markdown)
	if utf8.RuneCountInString(result.Markdown) < 2 {
		return nil, errors.New("AI 未返回有效内容，请补充说明后重试")
	}
	result.Title = strings.TrimSpace(result.Title)
	if result.Title == "" {
		result.Title = titleFromMarkdown(result.Markdown)
	}
	if utf8.RuneCountInString(result.Title) > 100 {
		result.Title = truncateRunes(result.Title, 100)
	}
	result.Summary = strings.TrimSpace(result.Summary)
	if truncated {
		result.Summary = strings.TrimSpace(result.Summary + "（原文较长，已按核心内容处理）")
	}
	suggestions := make([]string, 0, len(result.Suggestions))
	for _, suggestion := range result.Suggestions {
		suggestion = strings.TrimSpace(suggestion)
		if suggestion == "" {
			continue
		}
		suggestions = append(suggestions, truncateRunes(suggestion, 100))
		if len(suggestions) >= 6 {
			break
		}
	}
	result.Suggestions = suggestions
	result.Usage = Usage{
		PromptTokens:     usage.PromptTokens,
		CompletionTokens: usage.CompletionTokens,
		Model:            client.Model(),
	}
	_ = s.cache.Put(ctx, userID, "markdown_ai", cacheKey, &result, reusecache.Metadata{
		Model:            result.Usage.Model,
		PromptTokens:     result.Usage.PromptTokens,
		CompletionTokens: result.Usage.CompletionTokens,
	})
	return &result, nil
}

func buildUserPrompt(mode, target, prompt, content string) string {
	modeInstruction := ""
	switch mode {
	case ModeGenerate:
		modeInstruction = "任务：根据用户要求从零创作完整内容。"
	case ModePolish:
		modeInstruction = "任务：在不改变事实和核心观点的前提下润色表达、修正语病、优化结构和可读性。"
	case ModeExpand:
		modeInstruction = "任务：保留原有观点，补充解释、论据框架和可执行细节；没有依据的数字不得自行编造。"
	case ModeShorten:
		modeInstruction = "任务：压缩冗余表达，只保留核心观点、关键事实和最重要的行动项。"
	case ModeStructure:
		modeInstruction = "任务：重新梳理信息层级，整理为清晰的标题、要点列表、表格或步骤，使其更易阅读。"
	case ModeCustom:
		modeInstruction = "任务：严格按照用户的自定义指令处理内容。"
	}
	targetLabel := "图片卡片"
	if target == "document" {
		targetLabel = "正式文档"
	}
	if content == "" {
		content = "（无已有正文，请根据用户要求创作）"
	}
	return fmt.Sprintf(`使用场景：%s
%s
用户要求：%s

已有 Markdown：
%s`, targetLabel, modeInstruction, fallback(prompt, "按最合适的方式完成处理"), content)
}

func normalizeMode(value string) string {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case ModeGenerate, "ai_generate":
		return ModeGenerate
	case ModePolish:
		return ModePolish
	case ModeExpand:
		return ModeExpand
	case ModeShorten:
		return ModeShorten
	case ModeStructure:
		return ModeStructure
	case ModeCustom:
		return ModeCustom
	default:
		return ModePolish
	}
}

func normalizeTarget(value string) string {
	if strings.EqualFold(strings.TrimSpace(value), "document") {
		return "document"
	}
	return "image"
}

func cleanMarkdown(value string) string {
	value = strings.TrimSpace(value)
	value = strings.TrimPrefix(value, "```markdown")
	value = strings.TrimPrefix(value, "```md")
	value = strings.TrimPrefix(value, "```")
	value = strings.TrimSuffix(value, "```")
	return strings.TrimSpace(value)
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

func titleFromMarkdown(markdown string) string {
	for _, line := range strings.Split(markdown, "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "#") {
			title := strings.TrimSpace(strings.TrimLeft(line, "#"))
			if title != "" {
				return truncateRunes(title, 100)
			}
		}
	}
	firstLine := strings.TrimSpace(strings.Split(markdown, "\n")[0])
	firstLine = strings.Trim(firstLine, "*_`> ")
	if firstLine != "" {
		return truncateRunes(firstLine, 100)
	}
	return "AI 生成内容"
}

func truncateRunes(value string, limit int) string {
	if limit <= 0 || utf8.RuneCountInString(value) <= limit {
		return value
	}
	return strings.TrimSpace(string([]rune(value)[:limit]))
}

func fallback(value, fallbackValue string) string {
	if strings.TrimSpace(value) != "" {
		return value
	}
	return fallbackValue
}
