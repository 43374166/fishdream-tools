package ai

import (
	"strings"
	"testing"

	"FishDreamGo/internal/platform/config"
)

func TestSettingsAPIKeyEncryptionRoundTrip(t *testing.T) {
	service := NewSettingsService(nil, config.AIConfig{}, "test-encryption-secret")
	original := "sk-test-deepseek-secret"

	encrypted, err := service.encrypt(original)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(encrypted, original) {
		t.Fatal("encrypted value contains plaintext")
	}
	decrypted, err := service.decrypt(encrypted)
	if err != nil {
		t.Fatal(err)
	}
	if decrypted != original {
		t.Fatalf("round trip mismatch: %q", decrypted)
	}
}

func TestSettingsEncryptionUsesRandomNonce(t *testing.T) {
	service := NewSettingsService(nil, config.AIConfig{}, "test-secret")
	first, err := service.encrypt("same-value")
	if err != nil {
		t.Fatal(err)
	}
	second, err := service.encrypt("same-value")
	if err != nil {
		t.Fatal(err)
	}
	if first == second {
		t.Fatal("ciphertext must differ because AES-GCM uses a random nonce")
	}
}

func TestAllUserFacingPromptDefaultsExist(t *testing.T) {
	prompts := map[string]string{
		"contract":          DefaultContractSystemPrompt,
		"ocr":               DefaultOCRSystemPrompt,
		"contractDraft":     DefaultContractDraftPrompt,
		"markdownImage":     DefaultMarkdownImagePrompt,
		"markdownDocument":  DefaultMarkdownDocumentPrompt,
		"photoPlanStageOne": DefaultPhotoPlanStageOnePrompt,
		"photoPlanStageTwo": DefaultPhotoPlanStageTwoPrompt,
		"videoPlanStageOne": DefaultVideoPlanStageOnePrompt,
		"videoPlanStageTwo": DefaultVideoPlanStageTwoPrompt,
		"ppt":               DefaultPPTGeneratePrompt,
		"wechatArticle":     DefaultWechatArticlePrompt,
		"dataAnalysis":      DefaultDataAnalysisPrompt,
	}
	for name, prompt := range prompts {
		if strings.TrimSpace(prompt) == "" {
			t.Fatalf("default prompt %s is empty", name)
		}
	}
	if !strings.Contains(DefaultPhotoPlanStageTwoPrompt, "{{ACTION_CATALOG}}") {
		t.Fatal("photo plan stage two prompt must keep ACTION_CATALOG placeholder")
	}
	for _, expected := range []string{"唯一故事主线", "storyBeat", "情绪节拍"} {
		if !strings.Contains(DefaultPhotoPlanStageOnePrompt, expected) {
			t.Fatalf("photo plan stage one prompt missing %q", expected)
		}
	}
	for _, expected := range []string{"模特看完知道自己怎么摆", "摄影师看完知道", "requestedAngles", "运动偏好"} {
		if !strings.Contains(DefaultPhotoPlanStageTwoPrompt, expected) {
			t.Fatalf("photo plan stage two prompt missing %q", expected)
		}
	}
	for _, expected := range []string{"storyPremise", "阻碍/冲突", "actionSummary", "editingPlan", "剪辑思路"} {
		if !strings.Contains(DefaultVideoPlanStageOnePrompt, expected) {
			t.Fatalf("video plan stage one prompt missing %q", expected)
		}
	}
	for _, expected := range []string{"空间连续性", "轴线与视线匹配", "expressionCue", "blocking.subjects", "editingPlan", "入点/出点"} {
		if !strings.Contains(DefaultVideoPlanStageTwoPrompt, expected) {
			t.Fatalf("video plan stage two prompt missing %q", expected)
		}
	}
}
