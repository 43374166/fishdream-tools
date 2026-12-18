package wechatarticle

import (
	"errors"
	"strings"
	"testing"
)

func TestNormalizeSaveDraft(t *testing.T) {
	got, err := normalizeSaveDraft(SaveDraftRequest{
		Title:       "  草稿标题  ",
		HTML:        " <p>正文</p> ",
		Theme:       "unknown",
		ThemeConfig: `{"primary":"#ABC","accent":"#123456","page":"bad","text":"#ABCDEF","radius":0}`,
		Topic:       "  文章主题  ",
		Outline:     "  要点一\n要点二  ",
		Tone:        "unknown",
	})
	if err != nil {
		t.Fatalf("normalizeSaveDraft returned error: %v", err)
	}
	if got.Title != "草稿标题" || got.HTML != "<p>正文</p>" ||
		got.Theme != DefaultTheme || got.Tone != DefaultTone ||
		got.Topic != "文章主题" || got.Outline != "要点一\n要点二" {
		t.Fatalf("unexpected normalized draft: %+v", got)
	}
	wantConfig := `{"primary":"#aabbcc","accent":"#123456","page":"#fbf8f4","text":"#abcdef","radius":0}`
	if got.ThemeConfig != wantConfig {
		t.Fatalf("unexpected normalized theme config: %q", got.ThemeConfig)
	}

	withoutRadius, err := normalizeThemeConfig(`{"primary":"#b8622a","accent":"#b8622a","page":"#fbf8f4","text":"#2a2320"}`)
	if err != nil {
		t.Fatalf("normalizeThemeConfig without radius failed: %v", err)
	}
	if !strings.Contains(withoutRadius, `"radius":12`) {
		t.Fatalf("missing radius should default to 12: %s", withoutRadius)
	}
	clampedRadius, err := normalizeThemeConfig(`{"radius":99}`)
	if err != nil || !strings.Contains(clampedRadius, `"radius":16`) {
		t.Fatalf("radius should be clamped to 16: %s, err=%v", clampedRadius, err)
	}

	if _, err := normalizeSaveDraft(SaveDraftRequest{ThemeConfig: "not-json"}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected malformed theme config to fail, got %v", err)
	}

	oversized := SaveDraftRequest{HTML: strings.Repeat("x", MaxHTMLBytes+1)}
	if _, err := normalizeSaveDraft(oversized); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected oversized HTML to fail, got %v", err)
	}

	invalidUTF8 := SaveDraftRequest{HTML: string([]byte{0xff, 0xfe})}
	if _, err := normalizeSaveDraft(invalidUTF8); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected invalid UTF-8 to fail, got %v", err)
	}
}

func TestCountHTMLWords(t *testing.T) {
	html := `<section><p>你好 <strong>世界</strong></p><p>AI&nbsp;测试</p></section>`
	if got := countHTMLWords(html); got != 8 {
		t.Fatalf("expected 8 visible characters, got %d", got)
	}
	if got := countHTMLWords("   "); got != 0 {
		t.Fatalf("expected empty count, got %d", got)
	}
}

func TestCountBlocksWords(t *testing.T) {
	ordered := true
	blocks := []Block{
		{Type: "heading", Text: "标题"},
		{Type: "paragraph", Text: "正文内容"},
		{Type: "list", Ordered: &ordered, Items: []string{"要点一", "要点二"}},
		{Type: "quote", Text: "引用"},
	}
	if got := countBlocksWords(blocks); got != 14 {
		t.Fatalf("expected 14 visible characters, got %d", got)
	}
}

func TestValidateRecordID(t *testing.T) {
	for _, valid := range []string{"wad_0123abc", "wag-ABC_9", "abc"} {
		if err := validateRecordID(valid); err != nil {
			t.Fatalf("expected %q to be valid: %v", valid, err)
		}
	}
	for _, invalid := range []string{"", "ab", "../draft", "wad_123/abc", strings.Repeat("a", 65)} {
		if err := validateRecordID(invalid); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("expected %q to be rejected, got %v", invalid, err)
		}
	}
}
