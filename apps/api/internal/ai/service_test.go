package ai

import (
	"strings"
	"testing"
	"unicode/utf8"

	"FishDreamGo/internal/file"
)

func TestSplitTextHonorsRuneLimit(t *testing.T) {
	text := strings.Repeat("合同条款内容。", 20)
	chunks := splitText(text, 25)
	if len(chunks) < 2 {
		t.Fatalf("expected multiple chunks, got %d", len(chunks))
	}
	for _, chunk := range chunks {
		if size := utf8.RuneCountInString(chunk); size > 25 {
			t.Fatalf("chunk exceeds limit: %d", size)
		}
	}
}

func TestStripJSONFence(t *testing.T) {
	raw := "```json\n{\"summary\":\"ok\"}\n```"
	if got := stripJSONFence(raw); got != `{"summary":"ok"}` {
		t.Fatalf("unexpected JSON: %s", got)
	}
}

func TestMergeAnalysisUsesHighestRiskAndRenumbers(t *testing.T) {
	target := ContractAnalysis{OverallRisk: "low", Score: 10}
	mergeAnalysis(&target, ContractAnalysis{
		Summary:     "第一部分",
		OverallRisk: "high",
		Score:       80,
		Issues: []AnalysisIssue{
			{ID: "old", Severity: "high", ClauseTitle: "付款"},
		},
	})
	if target.OverallRisk != "high" || target.Score != 80 {
		t.Fatalf("risk merge failed: %+v", target)
	}
	if target.Issues[0].ID != "R1" {
		t.Fatalf("issue was not renumbered: %s", target.Issues[0].ID)
	}
}

func TestContractTextCacheKeyIsStableAndContentScoped(t *testing.T) {
	first := contractTextCacheKey("same contract")
	second := contractTextCacheKey("same contract")
	different := contractTextCacheKey("different contract")
	if first == "" || len(first) != 64 {
		t.Fatalf("unexpected cache key: %q", first)
	}
	if first != second {
		t.Fatal("same contract text must produce the same cache key")
	}
	if first == different {
		t.Fatal("different contract text must not share a cache key")
	}
}

func TestFileContentCacheKeyUsesFullContractContent(t *testing.T) {
	first := fileContentCacheKey([]byte("contract A"))
	second := fileContentCacheKey([]byte("contract A"))
	different := fileContentCacheKey([]byte("contract B"))
	if first == "" || len(first) != 64 {
		t.Fatalf("unexpected cache key: %q", first)
	}
	if first != second {
		t.Fatal("same file content must produce the same cache key")
	}
	if first == different {
		t.Fatal("different file content must not share a cache key")
	}
}

func TestIsImageDocument(t *testing.T) {
	if !isImageDocument(file.FileInfo{FileName: "scan.PNG"}) {
		t.Fatal("PNG upload must use OCR")
	}
	if !isImageDocument(file.FileInfo{FileName: "contract", Ext: "jpg"}) {
		t.Fatal("extension-only image metadata must use OCR")
	}
	if isImageDocument(file.FileInfo{FileName: "contract.pdf", Ext: ".pdf"}) {
		t.Fatal("PDF must keep server-side extraction path")
	}
}
