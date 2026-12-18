package dataanalysis

import (
	"errors"
	"strings"
	"testing"
)

func TestNormalizeRequestSanitizesPayload(t *testing.T) {
	req := AnalyzeRequest{
		FileName:      "",
		FocusQuestion: "  " + strings.Repeat("问题", 300) + "  ",
		Columns: []ColumnMeta{{
			Name: "  销售额  ",
			Type: "unknown",
			TopValues: []ValueCount{
				{Value: strings.Repeat("值", 80), Count: 1},
			},
		}},
		SampleRows:    make([]map[string]any, 35),
		LocalFindings: []string{strings.Repeat("发现", 200)},
	}
	normalized, err := normalizeRequest(req)
	if err != nil {
		t.Fatalf("normalizeRequest: %v", err)
	}
	if normalized.FileName != "上传数据" {
		t.Fatalf("FileName = %q", normalized.FileName)
	}
	if len([]rune(normalized.FocusQuestion)) != 500 {
		t.Fatalf("FocusQuestion length = %d, want 500", len([]rune(normalized.FocusQuestion)))
	}
	if normalized.Columns[0].Name != "销售额" || normalized.Columns[0].Type != "text" {
		t.Fatalf("column = %+v", normalized.Columns[0])
	}
	if len([]rune(normalized.Columns[0].TopValues[0].Value)) != 60 {
		t.Fatalf("top value was not clipped")
	}
	if len(normalized.SampleRows) != 30 {
		t.Fatalf("sample rows = %d, want 30", len(normalized.SampleRows))
	}
	if len([]rune(normalized.LocalFindings[0])) != 300 {
		t.Fatalf("finding was not clipped")
	}
}

func TestNormalizeRequestRejectsInvalidColumns(t *testing.T) {
	for name, columns := range map[string][]ColumnMeta{
		"empty": {},
		"blank name": {
			{Name: "   "},
		},
		"too many": make([]ColumnMeta, 81),
	} {
		t.Run(name, func(t *testing.T) {
			_, err := normalizeRequest(AnalyzeRequest{Columns: columns})
			if !errors.Is(err, ErrInvalidInput) {
				t.Fatalf("err = %v, want ErrInvalidInput", err)
			}
		})
	}
}

func TestValidateAIResponseLimitsAndNormalizes(t *testing.T) {
	raw := aiRawResponse{
		Headline: "  核心结论  ",
		Overview: "  整体摘要  ",
		KeyFindings: []InsightItem{
			{Title: "发现 1", Detail: "说明 1", Evidence: "证据 1"},
			{Title: "发现 2", Detail: "说明 2"},
			{Title: "发现 3", Detail: "说明 3"},
			{Title: "发现 4", Detail: "说明 4"},
			{Title: "发现 5", Detail: "说明 5"},
			{Title: "发现 6", Detail: "说明 6"},
			{Title: "发现 7", Detail: "说明 7"},
			{Title: "  ", Detail: "应被忽略"},
		},
		Risks: []RiskItem{
			{Title: "风险", Detail: "说明", Severity: "high"},
		},
		Recommendations: []RecommendationItem{
			{Title: "建议", Detail: "行动", Priority: "MEDIUM"},
		},
		ChartIdeas: []ChartIdea{
			{Title: "趋势", Type: "invalid", X: "月份", Y: "销售额", Aggregation: "invalid", Reason: "观察变化"},
			{Title: "无字段来源", Type: "line", X: "", Y: "销售额"},
		},
	}
	result, err := validateAIResponse(raw)
	if err != nil {
		t.Fatalf("validateAIResponse: %v", err)
	}
	if result.Headline != "核心结论" || result.Overview != "整体摘要" {
		t.Fatalf("unexpected heading: %+v", result)
	}
	if len(result.KeyFindings) != 6 {
		t.Fatalf("key findings = %d, want 6", len(result.KeyFindings))
	}
	if result.Risks[0].Severity != "高" || result.Recommendations[0].Priority != "中" {
		t.Fatalf("levels were not normalized")
	}
	if len(result.ChartIdeas) != 1 || result.ChartIdeas[0].Type != "bar" || result.ChartIdeas[0].Aggregation != "sum" {
		t.Fatalf("chart idea = %+v", result.ChartIdeas)
	}
}

func TestValidateAIResponseRejectsMissingSections(t *testing.T) {
	cases := []aiRawResponse{
		{Overview: "摘要", KeyFindings: []InsightItem{{Title: "发现", Detail: "说明"}}},
		{Headline: "结论", Overview: "摘要"},
	}
	for _, raw := range cases {
		if _, err := validateAIResponse(raw); !errors.Is(err, ErrInvalidAI) {
			t.Fatalf("err = %v, want ErrInvalidAI", err)
		}
	}
}

func TestDecodeStrictJSONRejectsNonObjectAndExtraContent(t *testing.T) {
	var parsed aiRawResponse
	for _, raw := range []string{
		"```json\n{}\n```",
		`{"headline":"a"} {"overview":"b"}`,
		`{"headline":"a","unexpected":true}`,
	} {
		if err := decodeStrictJSON(raw, &parsed); err == nil {
			t.Fatalf("expected decode failure for %q", raw)
		}
	}
}

func TestBuildUserPromptUsesDefaultQuestionAndPayload(t *testing.T) {
	prompt := buildUserPrompt(AnalyzeRequest{FileName: "sales.xlsx"}, `{"rows":10}`)
	if !strings.Contains(prompt, "sales.xlsx") || !strings.Contains(prompt, `{"rows":10}`) {
		t.Fatalf("prompt missing data: %s", prompt)
	}
	if !strings.Contains(prompt, "整体数据质量检查") {
		t.Fatalf("prompt missing default focus question")
	}
}
