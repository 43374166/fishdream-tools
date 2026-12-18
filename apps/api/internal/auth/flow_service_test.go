package auth

import (
	"testing"
	"time"
)

func TestTokenHashIsStableAndNotPlaintext(t *testing.T) {
	first := tokenHash("123456")
	second := tokenHash("123456")
	if first != second {
		t.Fatal("token hash must be stable")
	}
	if first == "123456" || len(first) != 64 {
		t.Fatalf("unexpected token hash: %s", first)
	}
}

func TestNumericCodeHasSixDigits(t *testing.T) {
	for attempt := 0; attempt < 20; attempt++ {
		code, err := numericCode()
		if err != nil {
			t.Fatal(err)
		}
		if len(code) != 6 {
			t.Fatalf("unexpected code length: %s", code)
		}
	}
}

func TestBuildRegistrationVip(t *testing.T) {
	at := time.Date(2026, 12, 17, 10, 0, 0, 0, time.Local)
	gift := buildRegistrationVip(42, 7, at)
	if gift == nil ||
		gift.UserID != 42 ||
		gift.Status != "active" ||
		gift.PlanName != "注册体验会员" ||
		gift.GrantedBy != "system" ||
		gift.ExpiresAt != "2026-12-24 10:00:00" {
		t.Fatalf("unexpected registration VIP: %+v", gift)
	}
	if buildRegistrationVip(42, 0, at) != nil {
		t.Fatal("zero gift days must not create membership")
	}
}
