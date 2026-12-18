package markdownai

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestNormalizeModeAndTarget(t *testing.T) {
	if got := normalizeMode(""); got != ModePolish {
		t.Fatalf("unexpected default mode: %s", got)
	}
	if got := normalizeMode("generate"); got != ModeGenerate {
		t.Fatalf("unexpected generate mode: %s", got)
	}
	if got := normalizeTarget("DOCUMENT"); got != "document" {
		t.Fatalf("unexpected target: %s", got)
	}
	if got := normalizeTarget("image"); got != "image" {
		t.Fatalf("unexpected target: %s", got)
	}
}

func TestCleanMarkdownRemovesOuterFence(t *testing.T) {
	raw := "```markdown\n# 标题\n\n正文\n```"
	got := cleanMarkdown(raw)
	if got != "# 标题\n\n正文" {
		t.Fatalf("unexpected markdown: %q", got)
	}
}

func TestBuildUserPromptIncludesTargetAndContent(t *testing.T) {
	prompt := buildUserPrompt(ModePolish, "document", "更正式", "# 原稿\n内容")
	if !strings.Contains(prompt, "正式文档") || !strings.Contains(prompt, "更正式") || !strings.Contains(prompt, "# 原稿") {
		t.Fatalf("prompt lost required context: %s", prompt)
	}
}

func TestAssistResponseJSONShape(t *testing.T) {
	response := AssistResponse{Title: "标题", Markdown: "# 标题", Suggestions: []string{"建议"}}
	raw, err := json.Marshal(response)
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(raw), `"markdown":"# 标题"`) {
		t.Fatalf("unexpected JSON: %s", raw)
	}
}
