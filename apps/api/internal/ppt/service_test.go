package ppt

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestNormalizeDeckBuildsStableSlides(t *testing.T) {
	deck := Deck{
		Title: "  测试演示  ",
		Slides: []Slide{
			{Title: "封面", Subtitle: "副标题"},
			{Title: "核心内容", Bullets: []string{"要点一", " 要点一 ", "要点二", ""}},
			{Type: "metrics", Title: "数据", Items: []SlideItem{{Title: "增长", Value: "30%", Description: "同比增长"}}},
			{Title: "结束"},
		},
	}
	req := GenerateRequest{Title: "测试演示", Style: "tech", SlideCount: 8}
	normalizeDeck(&deck, req, false)
	if len(deck.Slides) != 4 {
		t.Fatalf("unexpected slide count: %d", len(deck.Slides))
	}
	if deck.Slides[0].Type != "cover" || deck.Slides[3].Type != "closing" {
		t.Fatalf("cover/closing inference failed: %+v", deck.Slides)
	}
	if len(deck.Slides[1].Bullets) != 2 {
		t.Fatalf("bullets were not deduplicated: %+v", deck.Slides[1].Bullets)
	}
	if deck.Slides[1].ID != "s2" {
		t.Fatalf("unexpected slide id: %s", deck.Slides[1].ID)
	}
}

func TestParseDeckAcceptsFencedJSON(t *testing.T) {
	raw := "```json\n" + `{"title":"演示","slides":[{"title":"封面"}]}` + "\n```"
	deck, err := parseDeck(raw)
	if err != nil {
		t.Fatal(err)
	}
	if deck.Title != "演示" || len(deck.Slides) != 1 {
		t.Fatalf("unexpected deck: %+v", deck)
	}
}

func TestBuildGeneratePromptRespectsInputBudget(t *testing.T) {
	source := strings.Repeat("源材料内容。", 1000)
	prompt, truncated := buildGeneratePrompt(GenerateRequest{
		Title:      "年度汇报",
		Topic:      "经营复盘",
		SlideCount: 10,
		Style:      "business_blue",
	}, source, 6000)
	if !truncated {
		t.Fatal("expected source to be truncated")
	}
	if len([]rune(prompt)) > 6500 {
		t.Fatalf("prompt exceeds budget: %d", len([]rune(prompt)))
	}
	if !strings.Contains(prompt, `"slides"`) {
		t.Fatalf("prompt lost JSON schema: %s", prompt[:200])
	}
}

func TestNormalizeExtractedTextRemovesPageMarkers(t *testing.T) {
	got := normalizeExtractedText("第 1 页 共 2 页\n\n核心观点\n\n---\n\n### 第 2 页\n\n结论")
	if strings.Contains(got, "第 1 页") || strings.Contains(got, "第 2 页") {
		t.Fatalf("page marker was not removed: %q", got)
	}
	if !strings.Contains(got, "核心观点") || !strings.Contains(got, "结论") {
		t.Fatalf("content was lost: %q", got)
	}
}

func TestNormalizeDeckJSONShape(t *testing.T) {
	deck := Deck{Title: "演示", Slides: []Slide{{Title: "封面"}}}
	normalizeDeck(&deck, GenerateRequest{Title: "演示"}, false)
	raw, err := json.Marshal(deck)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(raw), `"speakerNotes"`) {
		t.Fatalf("slide JSON shape is missing speakerNotes: %s", raw)
	}
}

func TestGenerateRequestAcceptsLegacyAndLooseFields(t *testing.T) {
	raw := `{"title":"旧版演示","theme":"tech","pageCount":"12","content":"旧版源内容","fileName":"legacy.pdf"}`
	var req GenerateRequest
	if err := json.Unmarshal([]byte(raw), &req); err != nil {
		t.Fatal(err)
	}
	if req.Title != "旧版演示" || req.Style != "tech" || req.SlideCount != 12 {
		t.Fatalf("legacy fields were not decoded: %+v", req)
	}
	if req.SourceText != "旧版源内容" || req.SourceName != "legacy.pdf" {
		t.Fatalf("legacy source aliases were not decoded: %+v", req)
	}
}

func TestGenerateRequestUnwrapsJSONString(t *testing.T) {
	raw, _ := json.Marshal(`{"title":"二次编码","slideCount":8}`)
	var req GenerateRequest
	if err := json.Unmarshal(raw, &req); err != nil {
		t.Fatal(err)
	}
	if req.Title != "二次编码" || req.SlideCount != 8 {
		t.Fatalf("wrapped JSON was not decoded: %+v", req)
	}
}

func TestBuildGeneratePromptSupportsAutomaticSlideCount(t *testing.T) {
	prompt, _ := buildGeneratePrompt(GenerateRequest{
		Title: "自动页数演示",
		Style: "editorial",
	}, "源材料", 12000)
	if !strings.Contains(prompt, "不设固定页数") {
		t.Fatalf("automatic slide count instruction is missing: %s", prompt)
	}
}
