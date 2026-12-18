package gadgetexport

import (
	"errors"
	"strings"
	"testing"
	"time"

	"FishDreamGo/internal/membership"
)

func TestPolicyForFreeAndPro(t *testing.T) {
	settings := &membership.FeatureSettings{
		GadgetFreeDailyQuota:         5,
		GadgetMemberDailyQuota:       100,
		GadgetFreeMaxLongEdge:        1440,
		GadgetMemberMaxLongEdge:      0,
		GadgetFreeAllowZip:           false,
		GadgetMemberAllowZip:         true,
		GadgetFreeWatermarkEnabled:   true,
		GadgetMemberWatermarkEnabled: false,
		GadgetWatermarkText:          "鱼梦工具 · 免费版",
		GadgetWatermarkOpacity:       0.35,
	}

	free := policyFor(settings, false)
	if free.DailyQuota != 5 ||
		free.MaxLongEdge != 1440 ||
		free.AllowZip {
		t.Fatalf("unexpected free policy: %+v", free)
	}
	if !free.Watermark.Enabled ||
		free.Watermark.Text != "鱼梦工具 · 免费版" ||
		free.Watermark.Opacity != 0.35 {
		t.Fatalf("free watermark config mismatch: %+v", free.Watermark)
	}

	pro := policyFor(settings, true)
	if pro.DailyQuota != 100 ||
		pro.MaxLongEdge != 0 ||
		!pro.AllowZip ||
		pro.Watermark.Enabled {
		t.Fatalf("unexpected pro policy: %+v", pro)
	}

	settings.GadgetMemberDailyQuota = 250
	settings.GadgetMemberMaxLongEdge = 3200
	settings.GadgetMemberWatermarkEnabled = true
	custom := policyFor(settings, true)
	if custom.DailyQuota != 250 || custom.MaxLongEdge != 3200 || !custom.Watermark.Enabled {
		t.Fatalf("custom member policy not applied: %+v", custom)
	}
}

func TestSignAndVerifyExportToken(t *testing.T) {
	svc := NewService(nil, "test-secret-for-gadget-export")
	fixedNow := time.Unix(1_800_000_000, 0)
	svc.now = func() time.Time { return fixedNow }
	claims := tokenClaims{
		TokenID:             "token-1",
		UserID:              42,
		Mode:                ModeNine,
		TargetWidth:         3000,
		TargetHeight:        4000,
		GridCount:           9,
		WantOriginalQuality: true,
		ExpiresAt:           fixedNow.Add(time.Minute).Unix(),
	}
	token, err := svc.signToken(claims)
	if err != nil {
		t.Fatal(err)
	}
	verified, err := svc.verifyToken(token)
	if err != nil {
		t.Fatal(err)
	}
	if *verified != claims {
		t.Fatalf("claims changed after round trip: %+v != %+v", *verified, claims)
	}

	tampered := token[:len(token)-1] + "x"
	if tampered == token {
		tampered = token[:len(token)-1] + "y"
	}
	if _, err := svc.verifyToken(tampered); !errors.Is(err, ErrInvalidToken) {
		t.Fatalf("tampered token must be rejected, got %v", err)
	}

	svc.now = func() time.Time { return fixedNow.Add(2 * time.Minute) }
	if _, err := svc.verifyToken(token); !errors.Is(err, ErrTokenExpired) {
		t.Fatalf("expired token must be rejected, got %v", err)
	}
}

func TestNormalizeAuthorizeRequest(t *testing.T) {
	req, err := normalizeAuthorizeRequest(AuthorizeRequest{
		Mode:         " NINE ",
		TargetWidth:  1200,
		TargetHeight: 1600,
	})
	if err != nil {
		t.Fatal(err)
	}
	if req.Mode != ModeNine || req.GridCount != 9 {
		t.Fatalf("unexpected normalized request: %+v", req)
	}

	cutoutReq, err := normalizeAuthorizeRequest(AuthorizeRequest{
		Mode:         " CUTOUT ",
		TargetWidth:  1600,
		TargetHeight: 2400,
	})
	if err != nil {
		t.Fatal(err)
	}
	if cutoutReq.Mode != ModeCutout || cutoutReq.GridCount != 9 {
		t.Fatalf("unexpected normalized cutout request: %+v", cutoutReq)
	}

	invalidCases := []AuthorizeRequest{
		{Mode: "zip", TargetWidth: 1200, TargetHeight: 1600},
		{Mode: ModeSingle, TargetWidth: 0, TargetHeight: 1600},
		{Mode: ModeSingle, TargetWidth: 1200, TargetHeight: 1600, GridCount: 4},
		{Mode: ModeSingle, TargetWidth: 30000, TargetHeight: 1600},
	}
	for _, invalid := range invalidCases {
		if _, err := normalizeAuthorizeRequest(invalid); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("expected invalid input for %+v, got %v", invalid, err)
		}
	}
}

func TestClaimsMustMatchAuthorization(t *testing.T) {
	claims := &tokenClaims{
		TokenID:             "token-1",
		UserID:              7,
		Mode:                ModeSingle,
		TargetWidth:         1000,
		TargetHeight:        1200,
		GridCount:           9,
		WantOriginalQuality: false,
	}
	auth := &Authorization{
		TokenID:             "token-1",
		UserID:              7,
		ExportMode:          ModeSingle,
		TargetWidth:         1000,
		TargetHeight:        1200,
		GridCount:           9,
		WantOriginalQuality: false,
	}
	if !claimsMatchAuthorization(claims, auth) {
		t.Fatal("matching claims should pass")
	}
	auth.TargetWidth = 900
	if claimsMatchAuthorization(claims, auth) {
		t.Fatal("changed export parameters must invalidate the binding")
	}
}

func TestTokenContainsNoImageData(t *testing.T) {
	svc := NewService(nil, "test-secret-for-gadget-export")
	svc.now = func() time.Time { return time.Unix(1_800_000_000, 0) }
	token, err := svc.signToken(tokenClaims{
		TokenID:      "only-metadata",
		UserID:       1,
		Mode:         ModeSingle,
		TargetWidth:  800,
		TargetHeight: 600,
		GridCount:    9,
		ExpiresAt:    time.Unix(1_800_000_060, 0).Unix(),
	})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(token, "data:image") || strings.Contains(token, "base64,") {
		t.Fatalf("export token must not carry image payloads: %s", token)
	}
}
