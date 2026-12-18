package membership

import "testing"

func TestMembershipIsActive(t *testing.T) {
	if !membershipIsActive(StatusActive, "") {
		t.Fatal("permanent membership must be active")
	}
	if membershipIsActive(StatusRevoked, "") {
		t.Fatal("revoked membership must not be active")
	}
	if membershipIsActive(StatusActive, "2000-01-01 00:00:00") {
		t.Fatal("expired membership must not be active")
	}
}

func TestFeatureRequired(t *testing.T) {
	settings := &Settings{
		ImageAuditRequired:      true,
		FullReportRequired:      false,
		ContractDraftRequired:   true,
		DataAnalysisAIRequired:  true,
		WechatArticleAIRequired: false,
		PPTAIRequired:           true,
		MarkdownAIRequired:      true,
	}
	if !featureRequired(settings, FeatureImageAudit) {
		t.Fatal("image audit should require membership")
	}
	if featureRequired(settings, FeatureFullReport) {
		t.Fatal("full report should remain open")
	}
	for _, feature := range []string{
		FeatureContractDraft,
		FeatureDataAnalysisAI,
		FeaturePPTAI,
		FeatureMarkdownAI,
	} {
		if !featureRequired(settings, feature) {
			t.Fatalf("%s should require membership", feature)
		}
	}
	if featureRequired(settings, FeatureWechatArticleAI) {
		t.Fatal("wechat article AI should remain open")
	}
}

func TestValidateUnlimitedRange(t *testing.T) {
	for _, value := range []int{-1, 0, 50, 100000} {
		if err := validateUnlimitedRange("测试额度", value, 100000); err != nil {
			t.Fatalf("value %d should be accepted: %v", value, err)
		}
	}
	for _, value := range []int{-2, 100001} {
		if err := validateUnlimitedRange("测试额度", value, 100000); err == nil {
			t.Fatalf("value %d should be rejected", value)
		}
	}
}

func TestSettingsViewPreservesConfigurableBenefits(t *testing.T) {
	item := &Settings{
		PlanFreeMonthlyAIQuota:       12,
		PlanMemberMonthlyAIQuota:     -1,
		PlanFreeProjectLimit:         8,
		PlanMemberProjectLimit:       88,
		VideoFreeMonthlyAIQuota:      15,
		VideoMemberMonthlyAIQuota:    150,
		VideoFreeProjectLimit:        9,
		VideoMemberProjectLimit:      99,
		GadgetFreeDailyQuota:         2,
		GadgetMemberDailyQuota:       22,
		GadgetFreeMaxLongEdge:        800,
		GadgetMemberMaxLongEdge:      3200,
		GadgetFreeAllowZip:           false,
		GadgetMemberAllowZip:         true,
		GadgetFreeWatermarkEnabled:   true,
		GadgetMemberWatermarkEnabled: true,
		GadgetWatermarkText:          "测试水印",
		GadgetWatermarkOpacity:       0.5,
		HistoryMemberRetentionDays:   30,
		ContractDraftRequired:        true,
		DataAnalysisAIRequired:       true,
		WechatArticleAIRequired:      true,
		PPTAIRequired:                true,
		MarkdownAIRequired:           true,
		RegisterVipDays:              7,
	}
	view := settingsView(item)
	if view.PlanFreeMonthlyAIQuota != 12 ||
		view.PlanMemberMonthlyAIQuota != -1 ||
		view.PlanMemberProjectLimit != 88 ||
		view.VideoPlanMemberMonthlyAIQuota != 150 ||
		view.VideoPlanMemberProjectLimit != 99 ||
		view.GadgetMemberDailyQuota != 22 ||
		view.GadgetMemberMaxLongEdge != 3200 ||
		!view.GadgetMemberWatermarkEnabled ||
		view.GadgetWatermarkText != "测试水印" ||
		view.GadgetWatermarkOpacity != 0.5 ||
		view.HistoryMemberRetentionDays != 30 ||
		!view.ContractDraftRequired ||
		!view.MarkdownAIRequired ||
		view.RegisterVipDays != 7 {
		t.Fatalf("settings view lost configurable benefits: %+v", view)
	}
}
