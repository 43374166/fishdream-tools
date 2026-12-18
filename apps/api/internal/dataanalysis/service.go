package dataanalysis

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"

	"gorm.io/gorm"

	"FishDreamGo/internal/ai"
	"FishDreamGo/internal/membership"
	"FishDreamGo/internal/platform/config"
)

var (
	ErrInvalidInput = errors.New("参数不合法")
	ErrInvalidAI    = errors.New("AI 返回的分析结构无效，请重试")
)

type Service struct {
	db         *gorm.DB
	settings   *ai.SettingsService
	membership *membership.Service
}

func NewService(db *gorm.DB, defaults config.AIConfig, secret string) *Service {
	return &Service{
		db:         db,
		settings:   ai.NewSettingsService(db, defaults, secret),
		membership: membership.NewService(db),
	}
}

func (s *Service) Analyze(ctx context.Context, userID int, req AnalyzeRequest) (*AnalyzeResponse, error) {
	if err := s.membership.Require(ctx, userID, membership.FeatureDataAnalysisAI); err != nil {
		return nil, err
	}
	normalized, err := normalizeRequest(req)
	if err != nil {
		return nil, err
	}
	effective, err := s.settings.Runtime(ctx)
	if err != nil {
		return nil, err
	}
	client := ai.NewDeepSeekClient(effective.Config)
	if !client.Enabled() {
		return nil, ai.ErrProviderNotConfigured
	}
	payload, err := json.Marshal(normalized)
	if err != nil {
		return nil, err
	}
	userPrompt := buildUserPrompt(normalized, string(payload))
	var lastErr error
	for attempt := 0; attempt < 2; attempt++ {
		prompt := userPrompt
		if attempt > 0 {
			prompt += "\n\n上一次输出未通过 JSON 字段校验。请严格输出指定 JSON 结构，不要多余字段。"
		}
		raw, usage, callErr := client.ChatJSON(ctx, effective.DataAnalysisPrompt, prompt, 4096)
		if callErr != nil {
			return nil, callErr
		}
		var parsed aiRawResponse
		if decodeErr := decodeStrictJSON(raw, &parsed); decodeErr != nil {
			lastErr = decodeErr
			continue
		}
		result, validateErr := validateAIResponse(parsed)
		if validateErr != nil {
			lastErr = validateErr
			continue
		}
		result.Usage = Usage{
			PromptTokens: usage.PromptTokens, CompletionTokens: usage.CompletionTokens,
			Model: client.Model(),
		}
		return result, nil
	}
	_ = lastErr
	return nil, ErrInvalidAI
}

func buildUserPrompt(req AnalyzeRequest, payload string) string {
	question := strings.TrimSpace(req.FocusQuestion)
	if question == "" {
		question = "请完成整体数据质量检查、关键发现、异常风险和行动建议。"
	}
	return fmt.Sprintf(`文件名：%s
用户关注问题：%s

以下为浏览器本地生成的统计摘要与样例数据（最多 30 行、80 列）：
%s

请严格按 system 中的 JSON 结构输出结论。`, req.FileName, question, payload)
}

func normalizeRequest(req AnalyzeRequest) (AnalyzeRequest, error) {
	req.FileName = clip(req.FileName, 180)
	if req.FileName == "" {
		req.FileName = "上传数据"
	}
	req.FocusQuestion = clip(req.FocusQuestion, 500)
	if len(req.Columns) == 0 || len(req.Columns) > 80 {
		return req, fmt.Errorf("%w: 字段数量必须在 1 到 80 之间", ErrInvalidInput)
	}
	if req.Metrics.Rows < 0 || req.Metrics.Rows > 100_000_000 {
		return req, fmt.Errorf("%w: 数据行数不合法", ErrInvalidInput)
	}
	if len(req.SampleRows) > 30 {
		req.SampleRows = req.SampleRows[:30]
	}
	columns := make([]ColumnMeta, 0, len(req.Columns))
	for _, raw := range req.Columns {
		col := raw
		col.Name = clip(col.Name, 80)
		if col.Name == "" {
			return req, fmt.Errorf("%w: 字段名不能为空", ErrInvalidInput)
		}
		switch col.Type {
		case "number", "date", "category", "text", "boolean":
		default:
			col.Type = "text"
		}
		if col.Missing < 0 {
			col.Missing = 0
		}
		if col.Unique < 0 {
			col.Unique = 0
		}
		if len(col.TopValues) > 8 {
			col.TopValues = col.TopValues[:8]
		}
		for i := range col.TopValues {
			col.TopValues[i].Value = clip(col.TopValues[i].Value, 60)
		}
		columns = append(columns, col)
	}
	req.Columns = columns
	if req.Metrics.Numeric != nil && len(req.Metrics.Numeric) > 30 {
		req.Metrics.Numeric = req.Metrics.Numeric[:30]
	}
	if req.LocalFindings != nil && len(req.LocalFindings) > 20 {
		req.LocalFindings = req.LocalFindings[:20]
	}
	for i := range req.LocalFindings {
		req.LocalFindings[i] = clip(req.LocalFindings[i], 300)
	}
	return req, nil
}

func validateAIResponse(raw aiRawResponse) (*AnalyzeResponse, error) {
	result := &AnalyzeResponse{
		Headline: clip(raw.Headline, 200), Overview: clip(raw.Overview, 1800),
	}
	if result.Headline == "" || result.Overview == "" {
		return nil, ErrInvalidAI
	}
	for _, item := range raw.KeyFindings {
		if len(result.KeyFindings) >= 6 {
			break
		}
		item.Title, item.Detail, item.Evidence = clip(item.Title, 120), clip(item.Detail, 800), clip(item.Evidence, 300)
		if item.Title != "" && item.Detail != "" {
			result.KeyFindings = append(result.KeyFindings, item)
		}
	}
	if len(result.KeyFindings) == 0 {
		return nil, ErrInvalidAI
	}
	for _, item := range raw.Risks {
		if len(result.Risks) >= 5 {
			break
		}
		item.Title, item.Detail = clip(item.Title, 120), clip(item.Detail, 700)
		item.Severity = normalizeLevel(item.Severity)
		if item.Title != "" && item.Detail != "" {
			result.Risks = append(result.Risks, item)
		}
	}
	for _, item := range raw.Recommendations {
		if len(result.Recommendations) >= 6 {
			break
		}
		item.Title, item.Detail = clip(item.Title, 120), clip(item.Detail, 700)
		item.Priority = normalizeLevel(item.Priority)
		if item.Title != "" && item.Detail != "" {
			result.Recommendations = append(result.Recommendations, item)
		}
	}
	for _, item := range raw.ChartIdeas {
		if len(result.ChartIdeas) >= 5 {
			break
		}
		item.Title, item.X, item.Y, item.Reason = clip(item.Title, 120), clip(item.X, 80), clip(item.Y, 80), clip(item.Reason, 300)
		switch item.Type {
		case "line", "bar", "pie", "scatter":
		default:
			item.Type = "bar"
		}
		switch item.Aggregation {
		case "sum", "avg", "count", "none":
		default:
			item.Aggregation = "sum"
		}
		if item.Title != "" && item.X != "" {
			result.ChartIdeas = append(result.ChartIdeas, item)
		}
	}
	return result, nil
}

func normalizeLevel(value string) string {
	switch strings.TrimSpace(value) {
	case "高", "high", "HIGH":
		return "高"
	case "中", "medium", "MEDIUM":
		return "中"
	default:
		return "低"
	}
}

func clip(value string, limit int) string {
	value = strings.TrimSpace(value)
	runes := []rune(value)
	if len(runes) <= limit {
		return value
	}
	return string(runes[:limit])
}

func decodeStrictJSON(raw string, target any) error {
	raw = strings.TrimSpace(raw)
	if raw == "" || !strings.HasPrefix(raw, "{") || strings.HasPrefix(raw, "```") {
		return errors.New("模型未返回纯 JSON 对象")
	}
	decoder := json.NewDecoder(strings.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return errors.New("JSON 对象后存在多余内容")
	}
	return nil
}
